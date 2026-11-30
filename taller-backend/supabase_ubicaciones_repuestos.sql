-- Ejecutar una vez en Supabase SQL Editor, antes de publicar la aplicación.
-- No se asignan ubicaciones físicas a los registros históricos.
BEGIN;
CREATE SCHEMA IF NOT EXISTS rujim_backup_ubicaciones_20261130;
REVOKE ALL ON SCHEMA rujim_backup_ubicaciones_20261130 FROM PUBLIC,anon,authenticated;
CREATE TABLE IF NOT EXISTS rujim_backup_ubicaciones_20261130.repuestos AS TABLE public.repuestos;
REVOKE ALL ON ALL TABLES IN SCHEMA rujim_backup_ubicaciones_20261130 FROM PUBLIC,anon,authenticated;
ALTER TABLE public.repuestos ADD COLUMN IF NOT EXISTS ubicaciones_stock jsonb NOT NULL DEFAULT '[]';
ALTER TABLE public.orden_repuestos ADD COLUMN IF NOT EXISTS ubicacion_salida jsonb;
ALTER TABLE public.detalle_ventas ADD COLUMN IF NOT EXISTS ubicacion_salida jsonb;

CREATE OR REPLACE FUNCTION public.validar_ubicaciones_repuesto(p jsonb) RETURNS int
LANGUAGE plpgsql SET search_path=public AS $$
DECLARE u jsonb; total bigint:=0; claves text[]:='{}'; clave text;
BEGIN
  IF p IS NULL OR jsonb_typeof(p)<>'array' OR jsonb_array_length(p)>100 THEN RAISE EXCEPTION 'Ubicaciones no válidas (máximo 100).'; END IF;
  FOR u IN SELECT value FROM jsonb_array_elements(p) LOOP
    IF jsonb_typeof(u)<>'object' OR coalesce(u->>'zona','') NOT IN ('tienda','almacen','sin_ubicar')
      OR jsonb_typeof(u->'estante') IS DISTINCT FROM 'string' OR jsonb_typeof(u->'posicion') IS DISTINCT FROM 'string'
      OR jsonb_typeof(u->'cantidad') IS DISTINCT FROM 'number' OR coalesce(u->>'cantidad','') !~ '^[0-9]+$'
      OR (u->>'cantidad')::numeric>100000000 THEN RAISE EXCEPTION 'Revisa zona, estante, posición y cantidad entera.'; END IF;
    IF u->>'zona'='sin_ubicar' THEN
      IF u->>'estante'<>'' OR u->>'posicion'<>'' THEN RAISE EXCEPTION 'Sin ubicar no tiene estante ni posición.'; END IF;
    ELSIF u->>'estante' !~ '^[A-Z0-9-]{1,20}$' OR u->>'posicion' !~ '^[A-Z0-9-]{1,20}$' THEN
      RAISE EXCEPTION 'Completa estante y posición con letras o números.';
    END IF;
    clave:=(u->>'zona')||'|'||(u->>'estante')||'|'||(u->>'posicion');
    IF clave=ANY(claves) THEN RAISE EXCEPTION 'No repitas una ubicación del mismo repuesto.'; END IF;
    claves:=array_append(claves,clave); total:=total+(u->>'cantidad')::bigint;
  END LOOP;
  IF total>100000000 THEN RAISE EXCEPTION 'Cantidad total fuera de rango.'; END IF;
  RETURN total::int;
END $$;

CREATE OR REPLACE FUNCTION public.ajustar_cantidad_ubicacion(p jsonb, lugar jsonb, delta int) RETURNS jsonb
LANGUAGE plpgsql SET search_path=public AS $$
DECLARE u jsonb; resultado jsonb:='[]'; encontrado boolean:=false; cantidad int;
BEGIN
  IF lugar IS NULL OR jsonb_typeof(lugar)<>'object' THEN RAISE EXCEPTION 'Selecciona la ubicación de salida.'; END IF;
  FOR u IN SELECT value FROM jsonb_array_elements(p) LOOP
    IF u->>'zona'=lugar->>'zona' AND u->>'estante'=lugar->>'estante' AND u->>'posicion'=lugar->>'posicion' THEN
      cantidad:=(u->>'cantidad')::int+delta;
      IF cantidad<0 THEN RAISE EXCEPTION 'Stock insuficiente en la ubicación seleccionada.'; END IF;
      u:=jsonb_set(u,'{cantidad}',to_jsonb(cantidad)); encontrado:=true;
    END IF;
    resultado:=resultado||jsonb_build_array(u);
  END LOOP;
  IF NOT encontrado THEN
    IF delta<0 THEN RAISE EXCEPTION 'La ubicación elegida ya no tiene existencias.'; END IF;
    resultado:=resultado||jsonb_build_array(jsonb_build_object('zona',lugar->>'zona','estante',lugar->>'estante','posicion',lugar->>'posicion','cantidad',delta));
  END IF;
  PERFORM validar_ubicaciones_repuesto(resultado);
  RETURN resultado;
END $$;

-- El campo stock sigue siendo el total utilizado por los informes existentes.
CREATE OR REPLACE FUNCTION public.proteger_stock_ubicaciones() RETURNS trigger
LANGUAGE plpgsql SET search_path=public AS $$
DECLARE sin_ubicar jsonb:='{"zona":"sin_ubicar","estante":"","posicion":""}';
BEGIN
  IF NEW.stock<0 THEN RAISE EXCEPTION 'El stock no puede ser negativo.'; END IF;
  IF TG_OP='INSERT' THEN
    IF NEW.ubicaciones_stock='[]' THEN NEW.ubicaciones_stock:=ajustar_cantidad_ubicacion('[]',sin_ubicar,NEW.stock); END IF;
  ELSIF NEW.stock<>OLD.stock AND NEW.ubicaciones_stock=OLD.ubicaciones_stock THEN
    -- Entradas/importaciones quedan pendientes de ubicar. Las salidas antiguas
    -- solo pueden consumir existencias sin ubicar; nunca adivinan un estante.
    NEW.ubicaciones_stock:=ajustar_cantidad_ubicacion(OLD.ubicaciones_stock,sin_ubicar,NEW.stock-OLD.stock);
  END IF;
  IF validar_ubicaciones_repuesto(NEW.ubicaciones_stock)<>NEW.stock THEN RAISE EXCEPTION 'La suma por ubicación debe coincidir con el stock total.'; END IF;
  RETURN NEW;
END $$;

-- Códigos internos estables; los códigos existentes no se reemplazan.
CREATE OR REPLACE FUNCTION public.completar_barra_repuesto() RETURNS trigger
LANGUAGE plpgsql SET search_path=public AS $$
DECLARE candidato text; sufijo int:=0;
BEGIN
  IF nullif(btrim(NEW.codigo_barra),'') IS NULL THEN
    IF TG_OP='UPDATE' AND nullif(btrim(OLD.codigo_barra),'') IS NOT NULL THEN NEW.codigo_barra:=OLD.codigo_barra;
    ELSE
      LOOP
        candidato:='RJM-'||lpad(NEW.id::text,greatest(8,length(NEW.id::text)),'0')||CASE WHEN sufijo=0 THEN '' ELSE '-'||sufijo::text END;
        PERFORM pg_advisory_xact_lock(hashtext('barra:'||candidato));
        EXIT WHEN NOT EXISTS(SELECT 1 FROM repuestos WHERE codigo_barra=candidato AND id<>NEW.id);
        sufijo:=sufijo+1;
      END LOOP;
      NEW.codigo_barra:=candidato;
    END IF;
  END IF;
  IF TG_OP='INSERT' OR NEW.codigo_barra IS DISTINCT FROM OLD.codigo_barra THEN
    PERFORM pg_advisory_xact_lock(hashtext('barra:'||NEW.codigo_barra));
    IF EXISTS(SELECT 1 FROM repuestos WHERE codigo_barra=NEW.codigo_barra AND id<>NEW.id) THEN RAISE EXCEPTION 'Este código de barras ya pertenece a otro repuesto.'; END IF;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS repuesto_completar_barra ON public.repuestos;
CREATE TRIGGER repuesto_completar_barra BEFORE INSERT OR UPDATE ON public.repuestos FOR EACH ROW EXECUTE FUNCTION completar_barra_repuesto();
UPDATE public.repuestos SET codigo_barra=codigo_barra WHERE nullif(btrim(codigo_barra),'') IS NULL;
UPDATE public.repuestos SET ubicaciones_stock=jsonb_build_array(jsonb_build_object('zona','sin_ubicar','estante','','posicion','','cantidad',stock)) WHERE ubicaciones_stock='[]';
DROP TRIGGER IF EXISTS repuesto_stock_ubicaciones ON public.repuestos;
CREATE TRIGGER repuesto_stock_ubicaciones BEFORE INSERT OR UPDATE ON public.repuestos FOR EACH ROW EXECUTE FUNCTION proteger_stock_ubicaciones();

CREATE TABLE IF NOT EXISTS public.repuesto_ubicaciones_historial (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  repuesto_id int REFERENCES repuestos(id) ON DELETE SET NULL,
  usuario_id int REFERENCES usuarios(id) ON DELETE SET NULL,
  anterior jsonb NOT NULL, actual jsonb NOT NULL, creado_en timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.repuesto_ubicaciones_historial ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.repuesto_ubicaciones_historial FROM anon, authenticated;
GRANT ALL ON public.repuesto_ubicaciones_historial TO service_role;
GRANT USAGE,SELECT ON SEQUENCE public.repuesto_ubicaciones_historial_id_seq TO service_role;

CREATE OR REPLACE FUNCTION public.guardar_ubicaciones_repuesto(p_repuesto int,p_usuario int,p_ubicaciones jsonb,p_anterior jsonb) RETURNS jsonb
LANGUAGE plpgsql SET search_path=public AS $$
DECLARE r repuestos%ROWTYPE; total int;
BEGIN
  IF NOT EXISTS(SELECT 1 FROM usuarios WHERE id=p_usuario AND rol='admin' AND activo=true) THEN RAISE EXCEPTION 'Solo administrador.'; END IF;
  SELECT * INTO r FROM repuestos WHERE id=p_repuesto FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Repuesto no encontrado.'; END IF;
  IF r.ubicaciones_stock IS DISTINCT FROM p_anterior THEN RAISE EXCEPTION 'El stock cambió. Cierra y vuelve a abrir las ubicaciones antes de guardar.'; END IF;
  total:=validar_ubicaciones_repuesto(p_ubicaciones);
  UPDATE repuestos SET ubicaciones_stock=p_ubicaciones,stock=total,updated_at=now() WHERE id=p_repuesto;
  INSERT INTO repuesto_ubicaciones_historial(repuesto_id,usuario_id,anterior,actual) VALUES(p_repuesto,p_usuario,r.ubicaciones_stock,p_ubicaciones);
  RETURN jsonb_build_object('stock',total,'ubicaciones_stock',p_ubicaciones);
END $$;

CREATE OR REPLACE FUNCTION public.modificar_repuesto_orden_ubicado(p_orden int,p_usuario int,p_repuesto int,p_detalle int,p_cantidad int,p_precio numeric,p_ubicacion jsonb) RETURNS void
LANGUAGE plpgsql SET search_path=public AS $$
DECLARE o ordenes_trabajo%ROWTYPE; d orden_repuestos%ROWTYPE; r repuestos%ROWTYPE; rol_actual text; lugar jsonb;
BEGIN
  SELECT rol INTO rol_actual FROM usuarios WHERE id=p_usuario AND activo=true;
  SELECT * INTO o FROM ordenes_trabajo WHERE id=p_orden FOR UPDATE;
  IF NOT FOUND OR rol_actual IS NULL OR (rol_actual<>'admin' AND (rol_actual<>'mecanico' OR o.mecanico_id IS DISTINCT FROM p_usuario)) THEN RAISE EXCEPTION 'Orden no asignada.'; END IF;
  IF EXISTS(SELECT 1 FROM reportes_servicio WHERE orden_id=o.id AND estado IN ('pendiente','aprobado')) THEN RAISE EXCEPTION 'El trabajo reportado está protegido.'; END IF;
  IF p_detalle IS NOT NULL THEN
    SELECT * INTO d FROM orden_repuestos WHERE id=p_detalle AND orden_id=o.id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'El repuesto no pertenece a esta orden.'; END IF;
    IF d.repuesto_id IS NOT NULL THEN
      SELECT * INTO r FROM repuestos WHERE id=d.repuesto_id FOR UPDATE;
      lugar:=coalesce(d.ubicacion_salida,'{"zona":"sin_ubicar","estante":"","posicion":""}');
      UPDATE repuestos SET stock=stock+d.cantidad,ubicaciones_stock=ajustar_cantidad_ubicacion(r.ubicaciones_stock,lugar,d.cantidad),updated_at=now() WHERE id=r.id;
    END IF;
    DELETE FROM orden_repuestos WHERE id=d.id;
  ELSE
    IF p_cantidad IS NULL OR p_cantidad<1 OR p_cantidad>10000 OR p_precio IS NULL OR p_precio<0 OR p_precio>1000000 THEN RAISE EXCEPTION 'Cantidad o precio no válidos.'; END IF;
    SELECT * INTO r FROM repuestos WHERE id=p_repuesto AND activo=true FOR UPDATE;
    IF NOT FOUND OR r.stock<p_cantidad THEN RAISE EXCEPTION 'Stock insuficiente o repuesto inactivo.'; END IF;
    UPDATE repuestos SET stock=stock-p_cantidad,ubicaciones_stock=ajustar_cantidad_ubicacion(r.ubicaciones_stock,p_ubicacion,-p_cantidad),updated_at=now() WHERE id=r.id;
    INSERT INTO orden_repuestos(orden_id,repuesto_id,cantidad,precio_unitario,ubicacion_salida) VALUES(o.id,r.id,p_cantidad,p_precio,p_ubicacion);
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.registrar_venta_ubicada(p_usuario int,p_venta jsonb) RETURNS jsonb
LANGUAGE plpgsql SET search_path=public AS $$
DECLARE item jsonb; r repuestos%ROWTYPE; vid int; num text; cantidad int; precio numeric; descuento numeric; base numeric:=0; impuesto numeric;
BEGIN
  IF NOT EXISTS(SELECT 1 FROM usuarios WHERE id=p_usuario AND rol IN ('admin','mecanico') AND activo=true) THEN RAISE EXCEPTION 'Acceso no autorizado.'; END IF;
  IF jsonb_typeof(p_venta->'items') IS DISTINCT FROM 'array' OR jsonb_array_length(p_venta->'items') NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Carrito no válido.'; END IF;
  -- Orden de bloqueo estable; toda la venta se revierte si falta stock en una ubicación.
  PERFORM id FROM repuestos WHERE id IN (SELECT (value->>'repuesto_id')::int FROM jsonb_array_elements(p_venta->'items')) ORDER BY id FOR UPDATE;
  vid:=nextval(pg_get_serial_sequence('public.ventas','id'));
  num:='B-'||to_char(current_date,'YYYY')||'-'||lpad(vid::text,greatest(8,length(vid::text)),'0');
  INSERT INTO ventas(id,numero,cliente_nombre,cliente_dni,metodo_pago,subtotal,igv,total,notas,usuario_id)
    VALUES(vid,num,coalesce(nullif(p_venta->>'cliente_nombre',''),'Cliente general'),coalesce(p_venta->>'cliente_dni',''),coalesce(p_venta->>'metodo_pago','efectivo'),0,0,0,p_venta->>'notas',p_usuario);
  FOR item IN SELECT value FROM jsonb_array_elements(p_venta->'items') LOOP
    IF coalesce(item->>'cantidad','') !~ '^[0-9]+$' THEN RAISE EXCEPTION 'Cantidad no válida.'; END IF;
    cantidad:=(item->>'cantidad')::int; precio:=(item->>'precio_unitario')::numeric; descuento:=coalesce((item->>'descuento')::numeric,0);
    IF cantidad NOT BETWEEN 1 AND 10000 OR precio IS NULL OR precio NOT BETWEEN 0 AND 1000000 OR descuento NOT BETWEEN 0 AND precio THEN RAISE EXCEPTION 'Revisa cantidad, precio y descuento.'; END IF;
    SELECT * INTO r FROM repuestos WHERE id=(item->>'repuesto_id')::int AND activo=true FOR UPDATE;
    IF NOT FOUND OR r.stock<cantidad THEN RAISE EXCEPTION 'Stock insuficiente o repuesto inactivo.'; END IF;
    IF descuento>0 AND precio-descuento<r.precio_compra THEN RAISE EXCEPTION 'El descuento supera el margen permitido.'; END IF;
    UPDATE repuestos SET stock=stock-cantidad,ubicaciones_stock=ajustar_cantidad_ubicacion(r.ubicaciones_stock,item->'ubicacion_salida',-cantidad),updated_at=now() WHERE id=r.id;
    INSERT INTO detalle_ventas(venta_id,repuesto_id,cantidad,precio_unitario,subtotal,producto_nombre,producto_codigo,descuento,ubicacion_salida)
      VALUES(vid,r.id,cantidad,precio-descuento,round((precio-descuento)*cantidad,2),r.nombre,left(coalesce(r.codigo_barra,r.codigo,''),50),descuento,item->'ubicacion_salida');
    base:=base+round((precio-descuento)*cantidad,2);
  END LOOP;
  impuesto:=round(base*.18,2);
  UPDATE ventas SET subtotal=base,igv=impuesto,total=base+impuesto WHERE id=vid;
  RETURN jsonb_build_object('id',vid,'numero',num,'subtotal',base,'igv',impuesto,'total',base+impuesto,'mensaje','Venta registrada');
END $$;

CREATE OR REPLACE FUNCTION public.convertir_cotizacion_ubicada(p_id INT, p_usuario INT, p_ubicaciones JSONB)
RETURNS JSONB LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  c public.cotizaciones%ROWTYPE;
  item JSONB;
  indice text;
  ubicaciones_actuales jsonb;
  grupo RECORD;
  stock_actual INT;
  nueva_orden INT;
  codigo_orden TEXT;
  mano NUMERIC(10,2) := 0;
BEGIN
  IF NOT EXISTS(SELECT 1 FROM usuarios WHERE id=p_usuario AND activo=true AND rol='admin') THEN RAISE EXCEPTION 'Solo administrador.'; END IF;
  SELECT * INTO c FROM public.cotizaciones WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Cotización no encontrada.'; END IF;
  IF c.estado = 'convertida' THEN
    SELECT codigo INTO codigo_orden FROM public.ordenes_trabajo WHERE id = c.orden_id;
    RETURN jsonb_build_object('id', c.orden_id, 'codigo', codigo_orden);
  END IF;
  IF c.estado <> 'aprobada' THEN RAISE EXCEPTION 'El cliente debe aprobar la cotización antes de crear la orden.'; END IF;
  -- Bloquear repuestos en orden estable y sumar conceptos repetidos.
  FOR grupo IN SELECT (x->>'repuesto_id')::INT AS id, sum((x->>'cantidad')::INT) AS cantidad
    FROM jsonb_array_elements(c.items) x WHERE x->>'tipo' = 'repuesto'
    GROUP BY (x->>'repuesto_id')::INT ORDER BY (x->>'repuesto_id')::INT
  LOOP
    SELECT stock INTO stock_actual FROM public.repuestos WHERE id = grupo.id AND activo = true FOR UPDATE;
    IF NOT FOUND OR stock_actual < grupo.cantidad THEN RAISE EXCEPTION 'Stock insuficiente o repuesto inactivo (ID %). No se creó ninguna orden.', grupo.id; END IF;

  END LOOP;
  SELECT coalesce(sum((x->>'cantidad')::INT * (x->>'precio_unitario')::NUMERIC), 0) INTO mano
    FROM jsonb_array_elements(c.items) x WHERE x->>'tipo' = 'mano_obra';
  codigo_orden := 'OT-C' || c.id;
  INSERT INTO public.ordenes_trabajo(codigo,vehiculo_id,descripcion_problema,mano_obra,observaciones)
    VALUES(codigo_orden,c.vehiculo_id,c.descripcion,mano,'Presupuesto ' || c.codigo || ' aprobado por ' || c.aprobado_por || ' el ' || c.respondido_at::text)
    RETURNING id INTO nueva_orden;
  FOR item,indice IN SELECT value,(ordinality-1)::text FROM jsonb_array_elements(c.items) WITH ORDINALITY LOOP
    IF item->>'tipo' = 'repuesto' THEN
      SELECT ubicaciones_stock INTO ubicaciones_actuales FROM repuestos WHERE id=(item->>'repuesto_id')::int;
      UPDATE repuestos SET stock=stock-(item->>'cantidad')::int,ubicaciones_stock=ajustar_cantidad_ubicacion(ubicaciones_actuales,p_ubicaciones->indice,-(item->>'cantidad')::int),updated_at=now() WHERE id=(item->>'repuesto_id')::int;
      INSERT INTO public.orden_repuestos(orden_id,repuesto_id,cantidad,precio_unitario,repuesto_nombre,ubicacion_salida)
        VALUES(nueva_orden,(item->>'repuesto_id')::INT,(item->>'cantidad')::INT,(item->>'precio_unitario')::NUMERIC,item->>'descripcion',p_ubicaciones->indice);
    END IF;
  END LOOP;
  INSERT INTO public.seguimiento(orden_id,usuario_id,estado,comentario)
    VALUES(nueva_orden,p_usuario,'recibido','Orden creada desde ' || c.codigo || '. Autorización: ' || c.aprobado_por || '. Mano de obra: ' ||
      (SELECT coalesce(string_agg((x->>'descripcion') || ' x' || (x->>'cantidad'), '; '), '') FROM jsonb_array_elements(c.items) x WHERE x->>'tipo' = 'mano_obra'));
  UPDATE public.cotizaciones SET estado = 'convertida', orden_id = nueva_orden WHERE id = c.id;
  RETURN jsonb_build_object('id', nueva_orden, 'codigo', codigo_orden);
END;
$$;

-- Funciones accesibles únicamente desde el servidor autenticado.
DO $$ DECLARE f record; BEGIN
 FOR f IN SELECT p.oid::regprocedure firma FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname IN ('validar_ubicaciones_repuesto','ajustar_cantidad_ubicacion','proteger_stock_ubicaciones','completar_barra_repuesto','guardar_ubicaciones_repuesto','modificar_repuesto_orden_ubicado','registrar_venta_ubicada','convertir_cotizacion_ubicada') LOOP
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC,anon,authenticated',f.firma);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role',f.firma);
 END LOOP;
END $$;
NOTIFY pgrst, 'reload schema';
COMMIT;
