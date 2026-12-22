import { render, screen } from '@testing-library/react'
import { EffectPanel } from './EffectPreview'

describe('pre-sign effect', () => {
  it('renders the encode effect before signing', () => {
    render(
      <EffectPanel
        data={{
          kind: 'preview',
          res: { name: 'coin', _rev: 'unsigned:0' },
          env: { holder: 'addr' },
          note: 'Confirm in the wallet to sign.',
        }}
        onPreview={() => undefined}
      />,
    )
    const view = screen.getByTestId('pre-sign-effect')
    expect(view).toHaveTextContent('coin')
    expect(view).toHaveTextContent('effect.env')
    expect(view).toHaveTextContent('addr')
  })
})