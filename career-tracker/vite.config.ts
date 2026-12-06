import { copyFile, mkdir } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { defineConfig, loadEnv } from 'vite'

function isPublicKey(key: string) {
  if (/^sb_publishable_[\w-]+$/.test(key)) return true
  try {
    return JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString()).role === 'anon'
  } catch {
    return false
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd())
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY
  if (env.VITE_SUPABASE_URL) {
    const url = URL.parse(env.VITE_SUPABASE_URL)
    const loopback = url && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
    if (!url || url.username || url.password || url.search || url.hash
      || (url.protocol !== 'https:' && !(loopback && url.protocol === 'http:'))) {
      throw new Error('VITE_SUPABASE_URL에는 프로젝트의 공개 HTTPS 주소 또는 로컬 HTTP 주소를 입력하세요.')
    }
  }
  if (key && !isPublicKey(key)) {
    throw new Error('VITE_SUPABASE_PUBLISHABLE_KEY에는 publishable 또는 anon 키만 사용할 수 있습니다.')
  }
  return {
    base: process.env.PAGES_BASE || '/',
    plugins: [{
      name: 'password-reset-entry',
      async writeBundle(options) {
        const output = resolve(options.dir ?? 'dist')
        const recovery = join(output, 'reset-password')
        await mkdir(recovery, { recursive: true })
        await copyFile(join(output, 'index.html'), join(recovery, 'index.html'))
      },
    }],
  }
})
