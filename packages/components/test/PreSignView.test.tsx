// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { PreSignView } from '../src/provider/PreSignView'

describe('PreSignView', () => {
  it('renders effect.res and effect.env from encode', () => {
    render(
      <PreSignView
        effect={{
          res: { _rev: 'unsigned:0', name: 'coin' },
          env: { smartObject: 'prev:1' },
        }}
      />,
    )
    const view = screen.getByTestId('pre-sign-effect')
    const text = view.textContent || ''
    expect(text).toContain('effect.res')
    expect(text).toContain('coin')
    expect(text).toContain('effect.env')
    expect(text).toContain('prev:1')
    expect(text).toContain('unsigned transaction')
  })
})
