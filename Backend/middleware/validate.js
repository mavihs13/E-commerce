// Checks req.body (or req.query) against a zod schema and replaces it with the parsed
// result, so unknown fields are dropped and values are trimmed or converted.
//
// Failures answer 200 with success:false, like the rest of the API's business errors,
// because both React apps read response.data.message and only show a generic
// message for non-2xx responses.
const validate = (schema, source = "body") => (req, res, next) => {
    const result = schema.safeParse(req[source] ?? {});
    if (!result.success) {
        const issue = result.error.issues[0];
        const field = issue.path.join(".");
        return res.json({ success: false, message: field ? `${field}: ${issue.message}` : issue.message });
    }
    if (source === "query") {
        // Express 5 makes req.query a getter, so it can't be assigned; shadow it instead
        Object.defineProperty(req, "query", { value: result.data, writable: true, enumerable: true, configurable: true });
    } else {
        req[source] = result.data;
    }
    next();
};

export default validate;
