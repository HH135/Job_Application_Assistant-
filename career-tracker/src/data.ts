import { createClient } from '@supabase/supabase-js'

export const stages = ['헤드헌터에 서류 제출', '기업 접수 확인', '서류', '면접', '최종'] as const
export const results = ['미정', '대기', '통과', '탈락'] as const
export const statuses = ['진행 중', '결과 대기', '서류 탈락', '탈락', '최종 합격', '입사 고사', '지원 철회'] as const

export interface ApplicationInput {
  company: string
  role: string
  posting_title: string
  source: string
  posting_url: string
  materials_url: string
  applied_on: string | null
  stage: typeof stages[number]
  stage_result: typeof results[number]
  status: typeof statuses[number]
  notes: string
}

export interface Application extends ApplicationInput {
  id: string
  created_at: string
}

export const emptyApplication: ApplicationInput = {
  company: '', role: '', posting_title: '', source: '', posting_url: '', materials_url: '',
  applied_on: null, stage: '서류', stage_result: '미정', status: '진행 중', notes: '',
}

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

export const supabase = url && key ? createClient(url, key) : null

export function safeLink(input: string) {
  try {
    const url = new URL(input)
    return ['https:', 'http:'].includes(url.protocol) ? url.href : null
  } catch {
    return null
  }
}
