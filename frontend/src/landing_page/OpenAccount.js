import React from "react";
import { Link } from "react-router-dom";

export default function OpenAccount() {
  return (
    <div className="container p-5 mb-5">
      <div className="row text-center">
        <h1 className="mt-5">Open a Finora account</h1>
        <p>
          Create an account to practice with a virtual wallet.
        </p>
        <Link to="/signup"
          className="p-2 btn btn-primary fs-5 mb-5"
          style={{ width: "20%", margin: "0 auto" }}
        >
          Signup Now
        </Link>
      </div>
    </div>
  );
}
