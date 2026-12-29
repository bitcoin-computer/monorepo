import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

interface DropdownProps {
  onSelectMethod: (option: string) => void
  options: string[]
  selectionTitle: string
}

const Dropdown = (props: DropdownProps) => {
  const { onSelectMethod, options, selectionTitle } = props

  return (
    <Select
      onValueChange={(option) => {
        onSelectMethod(option.toLocaleLowerCase())
      }}
    >
      <SelectTrigger className="w-36" aria-label={selectionTitle}>
        <SelectValue placeholder={selectionTitle} />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option} value={option}>
            {option}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export default Dropdown
