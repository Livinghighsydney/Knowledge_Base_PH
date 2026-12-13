import client from "./client";

export const submitForm = ({ response_email, form_title, responses }) =>
  client.post("/forms/submit", { response_email, form_title, responses }).then((r) => r.data);
