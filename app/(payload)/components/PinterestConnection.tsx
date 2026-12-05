'use client'

import { useCallback, useEffect, useState } from 'react'

type Status = {
  connected: boolean
  boardId: string
  boardName: string
  expiresAt: string
  needsRefresh: boolean
}

type Board = { id: string; name: string; privacy: string }

export function PinterestConnection() {
  const [status, setStatus] = useState<Status | null>(null)
  const [boards, setBoards] = useState<Board[]>([])
  const [boardId, setBoardId] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  const loadStatus = async () => {
    try {
      const response = await fetch('/api/pinterest/oauth/status', { credentials: 'same-origin', cache: 'no-store' })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Could not load Pinterest status.')
      setStatus(data)
      setBoardId(data.boardId || '')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not load Pinterest status.')
    }
  }

  useEffect(() => {
    const result = new URLSearchParams(window.location.search).get('pinterest')
    if (result === 'connected') setMessage('Pinterest connected. Choose a board below.')
    else if (result === 'missing-config') setMessage('Add PINTEREST_APP_ID and PINTEREST_APP_SECRET in Netlify first.')
    else if (result === 'error') setMessage('Pinterest connection failed. Please try again.')
    void loadStatus()
  }, [])

  const loadBoards = useCallback(async () => {
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch('/api/pinterest/oauth/boards', { credentials: 'same-origin', cache: 'no-store' })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Could not load Pinterest boards.')
      setBoards(data.boards || [])
      if (!data.boards?.length) setMessage('No boards found. Create a board on Pinterest first.')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not load Pinterest boards.')
    } finally {
      setBusy(false)
    }
  }, [])

  useEffect(() => {
    if (status?.connected) void loadBoards()
  }, [loadBoards, status?.connected])

  const saveBoard = async () => {
    const board = boards.find((item) => item.id === boardId)
    if (!board) return
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch('/api/pinterest/oauth/board', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ boardId: board.id, boardName: board.name }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Could not save Pinterest board.')
      setMessage(`Board saved: ${board.name}`)
      await loadStatus()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not save Pinterest board.')
    } finally {
      setBusy(false)
    }
  }

  const publishDue = async () => {
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch('/api/pinterest/publish-due', { method: 'POST', credentials: 'same-origin' })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Could not publish due posts.')
      const failed = (data.results || []).filter((result: { status: string }) => result.status === 'failed').length
      setMessage(data.processed
        ? `Published ${data.processed - failed} post(s)${failed ? `; ${failed} failed` : ''}${data.remaining ? ` · ${data.remaining} remaining` : ''}.`
        : 'No due posts to publish.')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not publish due posts.')
    } finally {
      setBusy(false)
    }
  }

  const disconnect = async () => {
    if (!window.confirm('Disconnect this Pinterest account? Scheduled posts will not publish until you reconnect.')) return
    setBusy(true)
    try {
      const response = await fetch('/api/pinterest/oauth/disconnect', { method: 'POST', credentials: 'same-origin' })
      if (!response.ok) throw new Error('Could not disconnect Pinterest.')
      setBoards([])
      setMessage('Pinterest disconnected.')
      await loadStatus()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not disconnect Pinterest.')
    } finally {
      setBusy(false)
    }
  }

  if (!status) return <section style={{ marginBlock: 24 }}><p>{message || 'Loading Pinterest connection…'}</p></section>

  return <section style={{ marginBlock: 24, padding: 20, border: '1px solid var(--theme-elevation-200)', borderRadius: 'var(--brand-radius-sm)' }}>
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
      <div>
        <h2 style={{ margin: 0 }}>Pinterest connection</h2>
        <p style={{ margin: '6px 0 0', color: 'var(--brand-text-secondary)' }}>
          {status.connected ? `Connected${status.boardName ? ` · ${status.boardName}` : ''}` : 'Connect the Pinterest account used for scheduled product Pins.'}
        </p>
      </div>
      {status.connected
        ? <button type="button" className="btn btn--style-secondary btn--size-small" onClick={() => void disconnect()} disabled={busy}>Disconnect</button>
        : <button type="button" className="btn btn--style-primary btn--size-medium" onClick={() => { window.location.href = '/auth/pinterest/start' }}>Connect Pinterest</button>}
    </div>

    {status.connected && <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'end', gap: 12, marginTop: 16 }}>
      <label style={{ flex: '1 1 280px' }}>Publishing board
        <select value={boardId} onChange={(event) => setBoardId(event.target.value)} style={{ display: 'block', width: '100%', marginTop: 6 }}>
          <option value="">Choose a board</option>
          {boards.map((board) => <option key={board.id} value={board.id}>{board.name}</option>)}
        </select>
      </label>
      <button type="button" className="btn btn--style-secondary btn--size-medium" onClick={() => void loadBoards()} disabled={busy}>{busy ? 'Working…' : 'Load boards'}</button>
      <button type="button" className="btn btn--style-primary btn--size-medium" onClick={() => void saveBoard()} disabled={busy || !boardId}>Save board</button>
      <button type="button" className="btn btn--style-primary btn--size-medium" onClick={() => void publishDue()} disabled={busy || !status.boardId}>{busy ? 'Working…' : 'Publish due now'}</button>
    </div>}

    {status.connected && !status.boardId && <p style={{ marginBottom: 0, color: 'var(--brand-text-secondary)' }}>Choose and save a board before scheduled posts can publish.</p>}
    {status.connected && status.expiresAt && <p style={{ marginBottom: 0, color: 'var(--brand-text-secondary)' }}>Access token expires: {new Date(status.expiresAt).toLocaleString()}. It refreshes automatically before expiry.</p>}
    {message && <p role="status" style={{ marginBottom: 0 }}>{message}</p>}
  </section>
}
