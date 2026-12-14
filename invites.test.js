import { test } from 'node:test'
import assert from 'node:assert/strict'
import { inviteLink, readInvite } from './invites.js'

test('copy only the game address and room code', () => {
  const link = inviteLink(
    'https://raft.example/play/?lang=en&room=OLD222#tab',
    'ABCD23',
  )
  assert.equal(link, 'https://raft.example/play/?room=ABCD23')
  assert.deepEqual(readInvite(link), {
    code: 'ABCD23',
    cleanURL: 'https://raft.example/play/',
  })
  assert.throws(() => inviteLink(link, ''))
})

test('plain links do not join and consumed invites do not rejoin on reload', () => {
  const invitation = readInvite(
    'https://raft.example/?room=ab3d45&source=mail#top',
  )
  assert.equal(invitation.code, 'AB3D45')
  assert.equal(invitation.cleanURL, 'https://raft.example/?source=mail#top')
  assert.equal(readInvite(invitation.cleanURL), null)
})

test('invalid or ambiguous invitations cannot choose a room', () => {
  for (const query of [
    'room=',
    'room=ABCDE1',
    'room=ABCDEFZZ',
    'room=ABC234&room=DEF567',
    'room=ABC%20234',
  ])
    assert.equal(readInvite('https://raft.example/?' + query).code, '')
})
