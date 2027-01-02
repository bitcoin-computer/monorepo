import { screen, render } from '@testing-library/react'
import App from './App'

describe('App', () => {
  it('renders the App component', () => {
    render(<App />)
    expect(screen.getByRole('heading', { name: 'Chats' })).toBeInTheDocument()
  })
})
