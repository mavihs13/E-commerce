// Delivery address inputs, used at checkout and in the address book.
// `value` holds the fields; onChange(name, value) is called on each edit.
// Helpers for address objects are in utils/address.js.

function AddressFields({ value, onChange }) {
  const field = (name, placeholder, props = {}) => (
    <input
      required
      onChange={(event) => onChange(name, event.target.value)}
      name={name}
      value={value[name]}
      className='border border-gray-300 rounded py-1.5 px-3.5 w-full'
      type='text'
      placeholder={placeholder}
      aria-label={placeholder}
      {...props}
    />
  )

  return (
    <div className='flex flex-col gap-4'>
      <div className='flex gap-3'>
        {field('firstName', 'First name', { autoComplete: 'given-name' })}
        {field('lastName', 'Last name', { autoComplete: 'family-name' })}
      </div>
      {field('email', 'Email address', { type: 'email', autoComplete: 'email' })}
      {field('street', 'Street address', { autoComplete: 'street-address' })}
      <div className='flex gap-3'>
        {field('city', 'City', { autoComplete: 'address-level2' })}
        {field('state', 'State', { autoComplete: 'address-level1' })}
      </div>
      <div className='flex gap-3'>
        {field('zipcode', 'PIN / ZIP code', { inputMode: 'numeric', autoComplete: 'postal-code' })}
        {field('country', 'Country', { autoComplete: 'country-name' })}
      </div>
      {field('phone', 'Phone', { type: 'tel', autoComplete: 'tel' })}
    </div>
  )
}

export default AddressFields
