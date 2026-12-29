// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { nameToSend } from './rename'

describe('nameToSend', () => {
  const game = { title: 'Pokémon Rosso' }

  it('sends a new name without the spaces around it', () => {
    expect(nameToSend('  Rosso Ancora  ', game)).toBe('Rosso Ancora')
  })

  it('sends nothing when the name shown stays', () => {
    expect(nameToSend('Pokémon Rosso', game)).toBeNull()
    expect(nameToSend(' Pokémon Rosso ', game)).toBeNull()
  })

  it('sends a blank name as empty: back to the ROM’s title', () => {
    expect(nameToSend('   ', game)).toBe('')
  })
})
