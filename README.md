# RecomiendaYa

Aplicación web para descubrir y compartir recomendaciones de películas y series. Incluye registro e inicio de sesión con Supabase Auth; cada recomendación muestra el correo de su autor y solo su autor puede editarla o eliminarla.

Al publicar se guardan el título, género, tipo, puntuación, fecha de lanzamiento, portada, reseña y si es destacada. La portada se selecciona como archivo; se sube a Supabase Storage y en la columna `portada` de tipo texto se guarda su URL pública para mostrarla en el catálogo.

## Archivos

- `index.html`: interfaz de acceso, formulario y catálogo.
- `style.css`: estilos adaptables para escritorio y móvil.
- `main.js`: autenticación y operaciones de recomendaciones.
- `supasebaseClient.js`: URL y clave pública de Supabase.

## Configuración de Supabase

La aplicación usa el proyecto y la clave pública configurados en `supasebaseClient.js`. En Supabase, habilitá el proveedor **Email** y ejecutá una vez este SQL en el editor de SQL. La política de seguridad a nivel de fila (RLS) es necesaria: la interfaz oculta las acciones ajenas, pero RLS es lo que protege los datos en el servidor.

El bucket de portadas es público para que las imágenes se puedan ver en el catálogo. Las subidas están limitadas a imágenes de hasta 5 MB y a una carpeta propia por usuario; no subas imágenes privadas.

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

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'recomendaciones-portadas',
    'recomendaciones-portadas',
    true,
    5242880,
    ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']
)
ON CONFLICT (id) DO UPDATE
SET public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Users can upload their own recommendation covers" ON storage.objects;
CREATE POLICY "Users can upload their own recommendation covers"
    ON storage.objects FOR INSERT TO authenticated
    WITH CHECK (
        bucket_id = 'recomendaciones-portadas'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

DROP POLICY IF EXISTS "Users can delete their own recommendation covers" ON storage.objects;
CREATE POLICY "Users can delete their own recommendation covers"
    ON storage.objects FOR DELETE TO authenticated
    USING (
        bucket_id = 'recomendaciones-portadas'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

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
