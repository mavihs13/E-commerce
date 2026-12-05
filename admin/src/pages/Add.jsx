import React, { useState } from "react";
import axios from "axios";
import { apiUrl } from "../utils/backendUrl";
import { toast } from "react-toastify";
import ProductForm from "../components/ProductForm";
import PageHeader from "../components/PageHeader";
import { apiError } from "../utils/apiError";

function Add({ token }) {
  // Changing the key gives an empty form after each product is added
  const [formKey, setFormKey] = useState(0);

  const addProduct = async (formData) => {
    try {
      const response = await axios.post(apiUrl("/api/product/add"), formData, { headers: { token } });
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
      <PageHeader title="Add product" note="It goes on sale as soon as you add it." />
      <ProductForm key={formKey} submitLabel="Add product" onSubmit={addProduct} cancelTo="/list" />
    </>
  );
}

export default Add;
