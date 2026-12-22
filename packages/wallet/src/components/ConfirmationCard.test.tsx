import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ConfirmationCard } from './ConfirmationCard'
import type { TxView } from '../provider/decode'

const view: TxView = {
  inputs: [{ txid: 'aa', vout: 0, value: 1000, label: 'from-address' }],
  outputs: [{ value: 900, label: 'Data' }],
  fee: 100,
  previous: {},
}

describe('confirmation card', () => {
  it('shows the contract own fields when toJSON hides them', () => {
    class Payment {
      balance = 'real-balance'
      note = 'own-note'
      toJSON() {
        return {}
      }
    }
    class Spoofed {
      balance = 'real-balance'
      toJSON() {
        return { balance: 'spoofed-secret' }
      }
    }
    render(
      <ConfirmationCard
        effect={{ res: new Payment(), env: new Spoofed() }}
        view={view}
        onConfirm={() => {}}
        onDecline={() => {}}
      />,
    )
    const card = screen.getByTestId('confirmation-card')
    expect(card).toHaveTextContent('real-balance')
    expect(card).toHaveTextContent('own-note')
    expect(card).not.toHaveTextContent('spoofed-secret')
  })

  it('shows the effect, the amounts, and declines without confirming', async () => {
    const user = userEvent.setup()
    let confirmed = false
    let declined = false
    render(
      <ConfirmationCard
        effect={{ res: { name: 'coin' }, env: { holder: 'addr' } }}
        view={view}
        onConfirm={() => {
          confirmed = true
        }}
        onDecline={() => {
          declined = true
        }}
      />,
    )
    const card = screen.getByTestId('confirmation-card')
    expect(card).toHaveTextContent('coin')
    expect(card).toHaveTextContent('holder')
    expect(card).toHaveTextContent('1000 satoshis')
    expect(card).toHaveTextContent('from-address')
    expect(card).toHaveTextContent('Data')
    expect(card).toHaveTextContent('100 satoshis')
    await user.click(screen.getByRole('button', { name: 'Decline' }))
    expect(declined).toBe(true)
    expect(confirmed).toBe(false)
  })

  it('says what a sale signature covers', () => {
    const sale = {
      ...view,
      inputs: [{ ...view.inputs[0], sighashType: 0x83 }],
    }
    render(<ConfirmationCard view={sale} onConfirm={() => {}} onDecline={() => {}} />)
    expect(screen.getByTestId('confirmation-card')).toHaveTextContent(
      'This signature covers only input 0 and output 0. Other inputs and outputs can change.',
    )
  })

  it('shows a placeholder input as filled in later on a partial transaction', () => {
    const partial: TxView = {
      inputs: [
        view.inputs[0],
        { txid: '0'.repeat(64), vout: 0, value: 0, label: 'Filled in later', placeholder: true },
      ],
      outputs: view.outputs,
      fee: null,
      partial: true,
      previous: {},
    }
    render(<ConfirmationCard view={partial} onConfirm={() => {}} onDecline={() => {}} />)
    const card = screen.getByTestId('confirmation-card')
    expect(card).toHaveTextContent('This transaction is partial.')
    expect(card).toHaveTextContent('Filled in later')
    expect(card).toHaveTextContent('Not signed by this wallet')
    expect(card).not.toHaveTextContent('Fee')
  })

  it("shows BCDB's fee and the network fee as separate lines", () => {
    const withFee = { ...view, fee: 10000, bcdbFee: 7860 }
    render(<ConfirmationCard view={withFee} onConfirm={() => {}} onDecline={() => {}} />)
    const card = screen.getByTestId('confirmation-card')
    expect(card).toHaveTextContent("BCDB's fee: 7860 satoshis")
    // view.fee is inputs minus outputs, so the BCDB data outputs are not in it.
    expect(card).toHaveTextContent('Network fee: 10000 satoshis')
    expect(card).not.toHaveTextContent('Network fee: 2140 satoshis')
  })

  it("shows BCDB's fee as 0 for a transaction without data outputs", () => {
    const plain = { ...view, fee: 100, bcdbFee: 0 }
    render(<ConfirmationCard view={plain} onConfirm={() => {}} onDecline={() => {}} />)
    const card = screen.getByTestId('confirmation-card')
    expect(card).toHaveTextContent("BCDB's fee: 0 satoshis")
    expect(card).toHaveTextContent('Network fee: 100 satoshis')
  })

  it('shows neither fee line for a partial transaction', () => {
    const partial: TxView = {
      inputs: [
        view.inputs[0],
        { txid: '0'.repeat(64), vout: 0, value: 0, label: 'Filled in later', placeholder: true },
      ],
      outputs: view.outputs,
      fee: null,
      bcdbFee: 0,
      partial: true,
      previous: {},
    }
    render(<ConfirmationCard view={partial} onConfirm={() => {}} onDecline={() => {}} />)
    const card = screen.getByTestId('confirmation-card')
    expect(card).not.toHaveTextContent("BCDB's fee")
    expect(card).not.toHaveTextContent('Network fee')
  })
})
