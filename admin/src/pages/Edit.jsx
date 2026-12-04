import React, { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import { toast } from "react-toastify";
import { backendUrl } from "../App";
import ProductForm from "../components/ProductForm";
import PageHeader from "../components/PageHeader";
import { ArrowLeftIcon } from "../components/Icons";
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

  const back = (
    <Link to="/list" className="inline-flex items-center gap-1.5 py-1.5 text-sm text-muted hover:text-ink mb-3">
      <ArrowLeftIcon className="w-4 h-4" /> Products
    </Link>
  );

  if (error) {
    return (
      <>
        {back}
        <div className="card py-16 px-6 text-center">
          <h1 className="font-display text-2xl mb-2">Can't open this product</h1>
          <p className="text-sm text-muted">{error}</p>
        </div>
      </>
    );
  }
  if (!product) return <p className="py-16 text-center text-muted">Loading…</p>;

  return (
    <>
      {back}
      <PageHeader title="Edit product" note={product.name} />
      <ProductForm key={product._id} product={product} submitLabel="Save changes" onSubmit={saveProduct} cancelTo="/list" />
    </>
  );
}

export default Edit;
