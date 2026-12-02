-- Permite registrar una venta por encargo sin inventar existencias.
-- Ejecutar una sola vez en el SQL Editor del proyecto Supabase.
BEGIN;

ALTER TABLE public.detalle_ventas
  ADD COLUMN IF NOT EXISTS es_externo BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS proveedor_externo VARCHAR(150),
  ADD COLUMN IF NOT EXISTS producto_descripcion TEXT,
  ADD COLUMN IF NOT EXISTS precio_compra NUMERIC(10,2) NOT NULL DEFAULT 0.00;

CREATE OR REPLACE FUNCTION public.registrar_venta_ubicada(p_usuario INT, p_venta JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SET search_path=public
AS $$
DECLARE
  item JSONB;
  r repuestos%ROWTYPE;
  vid INT;
  num TEXT;
  cantidad INT;
  precio NUMERIC;
  costo NUMERIC;
  descuento NUMERIC;
  base NUMERIC := 0;
  impuesto NUMERIC;
  externo BOOLEAN;
  nombre TEXT;
  proveedor TEXT;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM usuarios WHERE id=p_usuario AND rol IN ('admin','mecanico') AND activo=true) THEN
    RAISE EXCEPTION 'Acceso no autorizado.';
  END IF;
  IF jsonb_typeof(p_venta->'items') IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Carrito no válido.';
  END IF;
  IF jsonb_array_length(p_venta->'items') NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION 'Carrito no válido.';
  END IF;

  -- Bloquear solo los repuestos físicos; una línea externa no consume inventario.
  PERFORM id FROM repuestos
    WHERE id IN (
      SELECT (value->>'repuesto_id')::INT
      FROM jsonb_array_elements(p_venta->'items')
      WHERE coalesce(value->>'es_externo','false') <> 'true'
    )
    ORDER BY id FOR UPDATE;

  vid := nextval(pg_get_serial_sequence('public.ventas','id'));
  num := 'B-' || to_char(current_date,'YYYY') || '-' || lpad(vid::TEXT,greatest(8,length(vid::TEXT)),'0');
  INSERT INTO ventas(id,numero,cliente_nombre,cliente_dni,metodo_pago,subtotal,igv,total,notas,usuario_id)
    VALUES(vid,num,coalesce(nullif(p_venta->>'cliente_nombre',''),'Cliente general'),coalesce(p_venta->>'cliente_dni',''),coalesce(p_venta->>'metodo_pago','efectivo'),0,0,0,p_venta->>'notas',p_usuario);

  FOR item IN SELECT value FROM jsonb_array_elements(p_venta->'items') LOOP
    externo := coalesce((item->>'es_externo')::BOOLEAN,FALSE);
    IF coalesce(item->>'cantidad','') !~ '^[0-9]+$' THEN RAISE EXCEPTION 'Cantidad no válida.'; END IF;
    cantidad := (item->>'cantidad')::INT;
    precio := (item->>'precio_unitario')::NUMERIC;
    descuento := coalesce((item->>'descuento')::NUMERIC,0);
    IF cantidad NOT BETWEEN 1 AND 10000 OR precio IS NULL OR precio NOT BETWEEN 0 AND 1000000 OR descuento NOT BETWEEN 0 AND precio THEN
      RAISE EXCEPTION 'Revisa cantidad, precio y descuento.';
    END IF;

    IF externo THEN
      nombre := trim(coalesce(item->>'nombre',''));
      proveedor := trim(coalesce(item->>'proveedor_externo',''));
      costo := coalesce((item->>'precio_compra')::NUMERIC,0);
      IF nombre = '' OR length(nombre) > 150 OR proveedor = '' OR length(proveedor) > 150 THEN
        RAISE EXCEPTION 'Indica el nombre del producto externo y su proveedor.';
      END IF;
      IF costo NOT BETWEEN 0 AND 1000000 OR precio <= 0 OR precio - descuento < costo THEN
        RAISE EXCEPTION 'El precio de venta con descuento no puede ser menor que el costo de compra.';
      END IF;
      INSERT INTO detalle_ventas(venta_id,repuesto_id,cantidad,precio_unitario,subtotal,producto_nombre,producto_codigo,descuento,es_externo,proveedor_externo,producto_descripcion,precio_compra)
        VALUES(vid,NULL,cantidad,precio-descuento,round((precio-descuento)*cantidad,2),nombre,'ENCARGO',descuento,TRUE,proveedor,nullif(trim(item->>'descripcion'),''),costo);
      base := base + round((precio-descuento)*cantidad,2);
      CONTINUE;
    END IF;

    SELECT * INTO r FROM repuestos WHERE id=(item->>'repuesto_id')::INT AND activo=true FOR UPDATE;
    IF NOT FOUND OR r.stock<cantidad THEN RAISE EXCEPTION 'Stock insuficiente o repuesto inactivo.'; END IF;
    IF descuento>0 AND precio-descuento<r.precio_compra THEN RAISE EXCEPTION 'El descuento supera el margen permitido.'; END IF;
    UPDATE repuestos SET stock=stock-cantidad,ubicaciones_stock=ajustar_cantidad_ubicacion(r.ubicaciones_stock,item->'ubicacion_salida',-cantidad),updated_at=now() WHERE id=r.id;
    INSERT INTO detalle_ventas(venta_id,repuesto_id,cantidad,precio_unitario,subtotal,producto_nombre,producto_codigo,descuento,ubicacion_salida,es_externo,precio_compra)
      VALUES(vid,r.id,cantidad,precio-descuento,round((precio-descuento)*cantidad,2),r.nombre,left(coalesce(r.codigo_barra,r.codigo,''),50),descuento,item->'ubicacion_salida',FALSE,r.precio_compra);
    base := base + round((precio-descuento)*cantidad,2);
  END LOOP;

  impuesto := round(base*.18,2);
  UPDATE ventas SET subtotal=base,igv=impuesto,total=base+impuesto WHERE id=vid;
  RETURN jsonb_build_object('id',vid,'numero',num,'subtotal',base,'igv',impuesto,'total',base+impuesto,'mensaje','Venta registrada');
END;
$$;

COMMIT;
