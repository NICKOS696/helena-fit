import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { adminGiftsApi, adminRecipesApi, adminWorkoutsApi } from '@/lib/api'
import { Gift, Copy, Check, Trash2 } from 'lucide-react'

interface GiftRow {
  id: string
  link: string
  status: 'available' | 'redeemed' | 'revoked'
  source: string
  note: string | null
  createdAt: string
  redeemedAt: string | null
  buyerName: string
  redeemedByName: string
  title: string
  type: 'WORKOUT' | 'RECIPE'
}

const day = (d?: string | null) =>
  d ? new Date(d).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', year: 'numeric' }) : ''

const STATUS: Record<GiftRow['status'], [string, string]> = {
  available: ['ждёт получателя', 'bg-amber-50 text-amber-700'],
  redeemed: ['открыт', 'bg-green-50 text-green-700'],
  revoked: ['отменён', 'bg-gray-100 text-gray-500'],
}

/**
 * Подарки: ссылки, по которым сборник открывается у того, кто её активировал.
 * Здесь выдаём ссылку вручную (оплата картой МИР) и видим все подарки.
 */
export const GiftsPage = () => {
  const qc = useQueryClient()
  const [target, setTarget] = useState('')
  const [note, setNote] = useState('')
  const [copied, setCopied] = useState('')
  const [error, setError] = useState('')

  const { data, isPending, isError } = useQuery({
    queryKey: ['admin-gifts'],
    queryFn: () => adminGiftsApi.list(),
  })
  const { data: rec } = useQuery({ queryKey: ['admin-recipe-collections'], queryFn: () => adminRecipesApi.getCollections() })
  const { data: wrk } = useQuery({ queryKey: ['admin-workout-collections'], queryFn: () => adminWorkoutsApi.getCollections() })
  const gifts: GiftRow[] = data?.data || []

  const copy = async (id: string, link: string) => {
    try {
      await navigator.clipboard.writeText(link)
      setCopied(id)
      setTimeout(() => setCopied(''), 1500)
    } catch {
      /* no-op */
    }
  }

  const createMut = useMutation({
    mutationFn: () => {
      const [type, id] = target.split(':')
      return adminGiftsApi.create({
        collectionType: type as 'WORKOUT' | 'RECIPE',
        collectionId: id,
        note: note.trim() || undefined,
      })
    },
    onSuccess: () => {
      setTarget('')
      setNote('')
      setError('')
      qc.invalidateQueries({ queryKey: ['admin-gifts'] })
    },
    onError: (e: any) => setError(e?.response?.data?.message || 'Не получилось создать подарок'),
  })
  const revokeMut = useMutation({
    mutationFn: (id: string) => adminGiftsApi.revoke(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-gifts'] }),
    onError: (e: any) => setError(e?.response?.data?.message || 'Не получилось отменить подарок'),
  })

  return (
    <div className="max-w-3xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Подарки</h1>
      <p className="text-sm text-gray-500 mb-5">
        Ссылка одноразовая: сборник откроется у первого, кто по ней перейдёт и нажмёт «Открыть подарок».
      </p>

      <div className="bg-white rounded-xl border border-gray-200 p-4 mb-5">
        <p className="font-semibold text-gray-900 mb-3">Выдать подарочную ссылку вручную</p>
        <div className="flex flex-col sm:flex-row gap-2">
          <select
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            className="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-sm"
          >
            <option value="">Выберите сборник</option>
            <optgroup label="Рецепты">
              {(rec?.data || []).map((c: any) => (
                <option key={c.id} value={`RECIPE:${c.id}`}>{c.title}</option>
              ))}
            </optgroup>
            <optgroup label="Тренировки">
              {(wrk?.data || []).map((c: any) => (
                <option key={c.id} value={`WORKOUT:${c.id}`}>{c.title}</option>
              ))}
            </optgroup>
          </select>
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={200}
            placeholder="Пометка: кто оплатил, для кого"
            className="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-sm"
          />
          <button
            onClick={() => createMut.mutate()}
            disabled={!target || createMut.isPending}
            className="flex items-center justify-center gap-2 px-4 py-2 bg-primary text-white rounded-lg text-sm disabled:opacity-50"
          >
            <Gift className="w-4 h-4" />
            Создать
          </button>
        </div>
        <p className="text-xs text-gray-500 mt-2">
          Для оплат картой МИР: после получения денег создайте ссылку и отправьте её покупателю.
        </p>
        {error && <p className="text-sm text-red-600 mt-2">{error}</p>}
      </div>

      {isError ? (
        <p className="text-sm text-red-600">Не получилось загрузить подарки. Обновите страницу.</p>
      ) : isPending ? (
        <p className="text-sm text-gray-500">Загрузка…</p>
      ) : gifts.length === 0 ? (
        <p className="text-sm text-gray-500">Подарков пока нет.</p>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 divide-y divide-gray-100">
          {gifts.map((g) => (
            <div key={g.id} className="p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium text-gray-900">{g.title}</p>
                  <p className="text-sm text-gray-500 mt-0.5">
                    {day(g.createdAt)} · {g.source === 'ADMIN' ? 'выдан вручную' : `оплата в боте${g.buyerName ? ` · ${g.buyerName}` : ''}`}
                    {g.note ? ` · ${g.note}` : ''}
                  </p>
                  {g.status === 'redeemed' && (
                    <p className="text-sm text-gray-500">
                      Открыл{g.redeemedByName ? `: ${g.redeemedByName}` : ''} · {day(g.redeemedAt)}
                    </p>
                  )}
                </div>
                <span className={`shrink-0 text-xs px-2 py-1 rounded-full ${STATUS[g.status][1]}`}>
                  {STATUS[g.status][0]}
                </span>
              </div>
              {g.status === 'available' && (
                <div className="flex items-center gap-2 mt-3">
                  <code className="flex-1 min-w-0 truncate text-xs bg-gray-50 border border-gray-200 rounded-lg px-2 py-1.5">
                    {g.link}
                  </code>
                  <button
                    onClick={() => copy(g.id, g.link)}
                    className="flex items-center gap-1 text-sm text-primary px-2 py-1.5"
                  >
                    {copied === g.id ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    {copied === g.id ? 'Скопировано' : 'Копировать'}
                  </button>
                  <button
                    onClick={() => {
                      if (window.confirm('Отменить подарок? Ссылка перестанет работать.')) revokeMut.mutate(g.id)
                    }}
                    aria-label="Отменить подарок"
                    className="p-1.5 text-gray-400 hover:text-red-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
