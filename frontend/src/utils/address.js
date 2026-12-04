// Delivery address helpers, shared by checkout and the address book

export const EMPTY_ADDRESS = {
  firstName: '',
  lastName: '',
  email: '',
  street: '',
  city: '',
  state: '',
  zipcode: '',
  country: '',
  phone: '',
}

// Copies only the address fields (saved addresses also carry an _id)
export const pickAddress = (address) =>
  Object.fromEntries(Object.keys(EMPTY_ADDRESS).map((key) => [key, address?.[key] ?? '']))

// One line summary, e.g. for a list of saved addresses
export const formatAddress = (address) =>
  [address.street, address.city, `${address.state} ${address.zipcode}`, address.country].join(', ')
