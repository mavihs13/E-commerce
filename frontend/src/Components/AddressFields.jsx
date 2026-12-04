// Delivery address inputs, used at checkout and in the address book.
// `value` holds the fields; onChange(name, value) is called on each edit.
// Helpers for address objects are in utils/address.js.

function AddressFields({ value, onChange }) {
  const field = (name, label, props = {}) => (
    <label className='flex flex-col gap-1.5 min-w-0 flex-1'>
      <span className='label'>{label}</span>
      <input
        required
        onChange={(event) => onChange(name, event.target.value)}
        name={name}
        value={value[name]}
        className='field'
        type='text'
        aria-label={label}
        {...props}
      />
    </label>
  )

  return (
    <div className='flex flex-col gap-4'>
      <div className='flex gap-3'>
        {field('firstName', 'First name', { autoComplete: 'given-name' })}
        {field('lastName', 'Last name', { autoComplete: 'family-name' })}
      </div>
      <div className='flex flex-col sm:flex-row gap-4 sm:gap-3'>
        {field('email', 'Email address', { type: 'email', autoComplete: 'email' })}
        {field('phone', 'Phone', { type: 'tel', autoComplete: 'tel' })}
      </div>
      {field('street', 'Street address', { autoComplete: 'street-address' })}
      <div className='flex gap-3'>
        {field('city', 'City', { autoComplete: 'address-level2' })}
        {field('state', 'State', { autoComplete: 'address-level1' })}
      </div>
      <div className='flex gap-3'>
        {field('zipcode', 'PIN / ZIP code', { inputMode: 'numeric', autoComplete: 'postal-code' })}
        {field('country', 'Country', { autoComplete: 'country-name' })}
      </div>
    </div>
  )
}

export default AddressFields
