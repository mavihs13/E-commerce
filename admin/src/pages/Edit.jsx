import React, { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import { toast } from "react-toastify";
import { backendUrl } from "../App";
import ProductForm from "../components/ProductForm";
import { apiError } from "../utils/apiError";

function Edit({ token }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const [product, setProduct] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    axios
      .post(backendUrl + "/api/product/single", { productId: id })
      .then(({ data }) => (data.success ? setProduct(data.product) : setError(data.message)))
      .catch((err) => setError(apiError(err)));
  }, [id]);

  const saveProduct = async (formData) => {
    formData.append("id", id);
    try {
      const response = await axios.post(backendUrl + "/api/product/update", formData, { headers: { token } });
      if (response.data.success) {
        toast.success(response.data.message);
        navigate("/list");
      } else {
        toast.error(response.data.message);
      }
    } catch (err) {
      console.log(err);
      toast.error(apiError(err));
    }
  };

  if (error) return <p className="text-red-600">{error}</p>;
  if (!product) return <p>Loading…</p>;

  return (
    <>
      <Link to="/list" className="text-sm text-gray-500 hover:text-black">← Back to products</Link>
      <h1 className="mt-2 mb-4 text-lg">Edit product</h1>
      <ProductForm key={product._id} product={product} submitLabel="SAVE" onSubmit={saveProduct} />
    </>
  );
}

export default Edit;
