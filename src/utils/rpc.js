import { supabase } from '@/supabaseClient'
import { getStoredToken } from '@/utils/auth'
import { getReadableError } from '@/utils/helpers'

export const SESSION_EXPIRED_EVENT = 'campusplay:session-expired'

export async function callAuthRpc(fnName, args = {}) {
  const { data, error } = await supabase.rpc(fnName, args)
  if (error) {
    throw new Error(getReadableError(error))
  }
  if (!data || data.ok !== true) {
    const err = new Error(data?.message || 'Request could not be completed. Please try again.')
    err.code = data?.code || null
    throw err
  }
  return data
}

export async function callProtectedRpc(fnName, args = {}, token = null) {
  const activeToken = token || getStoredToken()
  if (!activeToken) {
    window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT))
    throw new Error('Your session is missing. Please log in again.')
  }

  const { data, error } = await supabase.rpc(fnName, {
    ...args,
    p_token: activeToken,
  })

  if (error) {
    const readable = getReadableError(error)
    if (String(error.message || '').includes('INVALID_SESSION')) {
      window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT))
    }
    throw new Error(readable)
  }

  return data
}
