// A message from the API, also for errors it answers with a non-2xx status
export const apiError = (error) => error.response?.data?.message || error.message;
