// https://res.cloudinary.com/<cloud>/image/upload/v1712345678/folder/name.jpg -> "folder/name"
export const getPublicIdFromUrl = (url) => {
    const match = /\/upload\/(?:v\d+\/)?(.+)\.[a-z0-9]+$/i.exec(url || "");
    return match ? decodeURIComponent(match[1]) : null;
};
