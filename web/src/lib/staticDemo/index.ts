// Entry point for the static (GitHub Pages) demo.
//
// The implementation — a 129 kB content snapshot plus the analysis code — is
// imported lazily, so the normal build (local app, Go backend) never downloads
// or parses any of it. `STATIC_DEMO` is a build-time constant: with the flag
// off, the branch below is dead code and the dynamic import never runs.

export const STATIC_DEMO = import.meta.env.VITE_STATIC_DEMO === '1'

type Runtime = typeof import('./runtime')

let runtime: Promise<Runtime> | null = null

function load(): Promise<Runtime> {
  runtime ??= import('./runtime')
  return runtime
}

export async function demoRequest<T>(
  path: string,
  method: string,
  body?: unknown,
  form?: FormData,
): Promise<T> {
  const impl = await load()
  return impl.demoRequest<T>(path, method, body, form)
}

export async function demoDownload(path: string): Promise<Blob> {
  const impl = await load()
  return impl.demoDownload(path)
}
