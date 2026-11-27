import React from 'react'
import ReactSelect from 'react-select'
import { cn } from '@/lib/utils'

const primary = 'hsl(var(--primary))'
const primaryForeground = 'hsl(var(--primary-foreground))'
const destructive = 'hsl(var(--destructive))'
const mutedForeground = 'hsl(var(--muted-foreground))'

export interface SelectOption {
  value: string
  label: string
  data?: {
    icon?: string
    description?: string
  }
}

interface SearchableSelectProps {
  value?: SelectOption | SelectOption[] | null
  onChange: (value: SelectOption | SelectOption[] | null) => void
  options: SelectOption[]
  isMulti?: boolean
  isSearchable?: boolean
  isClearable?: boolean
  placeholder?: string
  isDisabled?: boolean
  className?: string
  error?: boolean
  onBlur?: () => void
}

export const SearchableSelect: React.FC<SearchableSelectProps> = ({
  value,
  onChange,
  options,
  isMulti = false,
  isSearchable = true,
  isClearable = true,
  placeholder = 'Select an option...',
  isDisabled = false,
  className,
  error = false,
  onBlur,
}) => {
  const handleChange = (newValue: unknown) => {
    if (isMulti) {
      onChange(newValue as SelectOption[])
    } else {
      onChange(newValue as SelectOption | null)
    }
  }

  return (
    <div className={cn('w-full', className)}>
      <ReactSelect
        value={value}
        onChange={handleChange}
        options={options}
        isMulti={isMulti}
        isSearchable={isSearchable}
        isClearable={isClearable}
        placeholder={placeholder}
        className="react-select-container"
        classNamePrefix="react-select"
        noOptionsMessage={() => 'No options available'}
        loadingMessage={() => 'Loading...'}
        isDisabled={isDisabled}
        menuPlacement="auto"
        closeMenuOnSelect={!isMulti}
        blurInputOnSelect={true}
        menuPosition="absolute"
        onBlur={onBlur}
        theme={(theme) => ({
          ...theme,
          colors: {
            ...theme.colors,
            neutral0: 'hsl(var(--popover))',
            neutral5: 'hsl(var(--muted))',
            neutral10: 'hsl(var(--muted))',
            neutral20: 'hsl(var(--input))',
            neutral30: mutedForeground,
            neutral40: mutedForeground,
            neutral50: mutedForeground,
            neutral60: mutedForeground,
            neutral80: 'hsl(var(--foreground))',
          },
        })}
        styles={{
          control: (provided, state) => {
            const borderColor = error ? destructive : state.isFocused ? primary : 'hsl(var(--input))'
            return {
              ...provided,
              minHeight: '36px',
              backgroundColor: state.isDisabled ? 'hsl(var(--muted))' : 'hsl(var(--card))',
              borderColor,
              borderRadius: '6px',
              boxShadow: state.isFocused || error ? `0 0 0 1px ${borderColor}` : 'none',
              '&:hover': {
                borderColor: error ? destructive : state.isDisabled ? borderColor : primary,
              },
            }
          },
          option: (provided, state) => ({
            ...provided,
            backgroundColor: state.isSelected
              ? primary
              : state.isFocused
                ? 'hsl(var(--accent))'
                : 'transparent',
            color: state.isSelected
              ? primaryForeground
              : state.isDisabled ? mutedForeground : 'hsl(var(--popover-foreground))',
            ':active': {
              backgroundColor: state.isSelected ? primary : 'hsl(var(--accent))',
            },
            '&:hover': {
              backgroundColor: state.isSelected ? primary : 'hsl(var(--accent))',
            },
          }),
          menu: (provided) => ({
            ...provided,
            color: 'hsl(var(--popover-foreground))',
            border: '1px solid hsl(var(--border))',
            zIndex: 99999,
          }),
          multiValue: (provided) => ({
            ...provided,
            backgroundColor: primary,
          }),
          multiValueLabel: (provided) => ({
            ...provided,
            color: primaryForeground,
          }),
          multiValueRemove: (provided) => ({
            ...provided,
            color: primaryForeground,
            '&:hover': {
              backgroundColor: destructive,
              color: 'hsl(var(--destructive-foreground))',
            },
          }),
        }}
        filterOption={(option, inputValue) => {
          if (!inputValue) return true
          return (
            option.label.toLowerCase().includes(inputValue.toLowerCase()) ||
            option.value.toLowerCase().includes(inputValue.toLowerCase())
          )
        }}
        formatOptionLabel={(option, { context }) => {
          // Custom option rendering
          if (context === 'menu') {
            return (
              <div className="flex items-center space-x-2">
                {option.data?.icon && (
                  <span className="opacity-75">{option.data.icon}</span>
                )}
                <span>{option.label}</span>
                {option.data?.description && (
                  <span className="ml-auto text-xs opacity-75">
                    {option.data.description}
                  </span>
                )}
              </div>
            )
          }
          return option.label
        }}
      />
    </div>
  )
}
