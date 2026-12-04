import axios from 'axios'
import { backendUrl } from '../App'

// An admin request; resolves to the API's answer ({ success, message, ... })
export const adminPost = (path, body, token) =>
  axios.post(backendUrl + path, body ?? {}, { headers: { token } }).then((response) => response.data)

// Lets the menu know order or review counts may have changed, so it updates its badges
export const COUNTS_CHANGED = 'admin:counts-changed'
export const countsChanged = () => window.dispatchEvent(new Event(COUNTS_CHANGED))
