import React, { useState } from "react";
import axios from "axios";
import { backendUrl } from "../App";
import { toast } from "react-toastify";
import ProductForm from "../components/ProductForm";
import { apiError } from "../utils/apiError";

function Add({ token }) {
  // Changing the key gives an empty form after each product is added
  const [formKey, setFormKey] = useState(0);

  const addProduct = async (formData) => {
    try {
      const response = await axios.post(backendUrl + "/api/product/add", formData, { headers: { token } });
      if (response.data.success) {
        toast.success(response.data.message);
        setFormKey((key) => key + 1);
      } else {
        toast.error(response.data.message);
      }
    } catch (error) {
      console.log(error);
      toast.error(apiError(error));
    }
  };

  return (
    <>
      <h1 className="mb-4 text-lg">Add product</h1>
      <ProductForm key={formKey} submitLabel="ADD" onSubmit={addProduct} />
    </>
  );
}

export default Add;
