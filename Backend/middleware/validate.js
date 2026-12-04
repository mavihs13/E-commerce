// Checks req.body against a zod schema and replaces it with the parsed result,
// so unknown fields are dropped and values are trimmed or converted.
//
// Failures answer 200 with success:false, like the rest of the API's business errors,
// because both React apps read response.data.message and only show a generic
// message for non-2xx responses.
const validate = (schema) => (req, res, next) => {
    const result = schema.safeParse(req.body ?? {});
    if (!result.success) {
        const issue = result.error.issues[0];
        const field = issue.path.join(".");
        return res.json({ success: false, message: field ? `${field}: ${issue.message}` : issue.message });
    }
    req.body = result.data;
    next();
};

export default validate;
