# RecomiendaYa

Aplicación web para descubrir y compartir recomendaciones de películas y series. Incluye registro e inicio de sesión con Supabase Auth; cada recomendación muestra el correo de su autor y solo su autor puede editarla o eliminarla.

Al publicar se guardan el título, género, tipo, puntuación, fecha de lanzamiento, portada, reseña y si es destacada. La portada se ingresa como URL pública porque la columna `portada` de Supabase es de tipo texto.

## Archivos

- `index.html`: interfaz de acceso, formulario y catálogo.
- `style.css`: estilos adaptables para escritorio y móvil.
- `main.js`: autenticación y operaciones de recomendaciones.
- `supasebaseClient.js`: URL y clave pública de Supabase.

## Configuración de Supabase

La aplicación usa el proyecto y la clave pública configurados en `supasebaseClient.js`. En Supabase, habilitá el proveedor **Email** y ejecutá una vez este SQL en el editor de SQL. La política de seguridad a nivel de fila (RLS) es necesaria: la interfaz oculta las acciones ajenas, pero RLS es lo que protege los datos en el servidor.

```sql
ALTER TABLE public.recomendacione
    ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE;

UPDATE public.recomendacione AS recommendation
SET user_id = auth_user.id
FROM auth.users AS auth_user
WHERE recommendation.user_id IS NULL
  AND lower(recommendation.user_email) = lower(auth_user.email);

ALTER TABLE public.recomendacione ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.recomendacione TO authenticated;

DROP POLICY IF EXISTS "Authenticated users can read recommendations" ON public.recomendacione;
CREATE POLICY "Authenticated users can read recommendations"
    ON public.recomendacione FOR SELECT TO authenticated
    USING (true);

DROP POLICY IF EXISTS "Users can create their own recommendations" ON public.recomendacione;
CREATE POLICY "Users can create their own recommendations"
    ON public.recomendacione FOR INSERT TO authenticated
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update their own recommendations" ON public.recomendacione;
CREATE POLICY "Users can update their own recommendations"
    ON public.recomendacione FOR UPDATE TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete their own recommendations" ON public.recomendacione;
CREATE POLICY "Users can delete their own recommendations"
    ON public.recomendacione FOR DELETE TO authenticated
    USING (auth.uid() = user_id);
```

La migración asocia las publicaciones existentes con la cuenta cuyo correo coincide. Las filas que no coincidan quedan sin propietario y no se pueden editar ni eliminar desde la aplicación.

## Ejecutar

Abrí `index.html` con un servidor estático local o publicá los archivos en un hosting estático. Para probar registro e inicio de sesión, confirmá el correo si la confirmación está habilitada en Supabase.
