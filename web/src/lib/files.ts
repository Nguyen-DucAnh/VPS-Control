// The file browser's API, served by VPS Control itself (files.go), not by the Beszel hub.
import { pb } from "@/lib/pb"

export interface FileEntry {
  name: string
  dir: boolean
  link?: boolean
  size: number
  mode: string
  modTime: number
}

export interface Listing {
  path: string
  entries: FileEntry[]
}

export interface SshTarget {
  configured: boolean
  user: string
  port: number
  hostKey?: string
}

export type FilesErrorCode = "not_configured" | "host_key" | "auth" | "dial" | "not_found" | "permission" | "too_large" | "off" | string

export class FilesError extends Error {
  constructor(
    public code: FilesErrorCode,
    message: string,
    public status: number,
  ) {
    super(message)
  }
}

async function call(path: string, init: RequestInit = {}): Promise<Response> {
  const res = await fetch(`/vpsc${path}`, {
    ...init,
    headers: { ...(init.headers ?? {}), Authorization: pb.authStore.token },
  })
  if (!res.ok) {
    let body: { code?: string; error?: string } = {}
    try {
      body = await res.json()
    } catch {
      /* not JSON */
    }
    throw new FilesError(body.code ?? String(res.status), body.error ?? res.statusText, res.status)
  }
  return res
}

const q = (p?: string) => (p ? `?path=${encodeURIComponent(p)}` : "")

export const filesApi = {
  publicKey: async () => ((await (await call("/key")).json()) as { publicKey: string }).publicKey,
  target: async (id: string) => (await (await call(`/systems/${id}/ssh`)).json()) as SshTarget,
  saveTarget: async (id: string, user: string, port: number) =>
    (await (
      await call(`/systems/${id}/ssh`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ user, port }) })
    ).json()) as SshTarget,
  forgetHostKey: async (id: string) => {
    await call(`/systems/${id}/hostkey`, { method: "DELETE" })
  },
  list: async (id: string, path?: string) => (await (await call(`/systems/${id}/ls${q(path)}`)).json()) as Listing,
  /** the start of a file, as bytes, to show it */
  read: async (id: string, path: string) => new Uint8Array(await (await call(`/systems/${id}/read${q(path)}`)).arrayBuffer()),
  download: async (id: string, path: string, name: string) => {
    const res = await call(`/systems/${id}/read${q(path)}&download=1`)
    const url = URL.createObjectURL(await res.blob())
    const a = document.createElement("a")
    a.href = url
    a.download = name
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
  },
}

/** the command that lets VPS Control's key log in as the user who runs it */
export function authorizeCommand(publicKey: string) {
  // the leading newline keeps the key on a line of its own when the file's last line has no newline
  // (sshd skips empty lines)
  return `mkdir -p ~/.ssh && chmod 700 ~/.ssh && printf '\\n%s\\n' '${publicKey}' >> ~/.ssh/authorized_keys && chmod 600 ~/.ssh/authorized_keys`
}

export function joinPath(dir: string, name: string) {
  return dir === "/" ? `/${name}` : `${dir}/${name}`
}

export function parentPath(p: string) {
  if (p === "/") return "/"
  const i = p.lastIndexOf("/")
  return i <= 0 ? "/" : p.slice(0, i)
}
