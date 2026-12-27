"use client";
import { useContext, useState } from "react";
import { ComputerContext, Modal } from "../common-components";
import Link from "next/link";
import { Counter } from "../contracts/counter";
import { NEXT_PUBLIC_COUNTER_MOD_SPEC } from "../contracts/modSpecs";
import { SmartContract } from "@bitcoin-computer/lib";
import { Button } from "@/components/ui/button";

function SuccessContent(rev: string) {
  return (
    <>
      <div id="mint-success" className="p-4 md:p-5 dark:text-gray-400">
        <div>
          You created a{" "}
          <Link
            id="counter-link"
            href={`/objects/${rev}`}
            className="font-medium text-primary hover:underline"
            onClick={() => {
              Modal.hideModal("success-modal");
            }}
          >
            counter
          </Link>
        </div>
      </div>
      <div className="flex items-center p-4 md:p-5 border-t border-gray-200 rounded-b dark:border-gray-600">
        <Button type="button" onClick={() => Modal.hideModal("success-modal")}>
          Close
        </Button>
      </div>
    </>
  );
}

function ErrorContent(msg: string) {
  return (
    <>
      <div className="p-4 md:p-5 dark:text-gray-400">
        <div>
          Something went wrong.
          <br />
          <br />
          {msg}
        </div>
      </div>
      <div className="flex items-center p-4 md:p-5 border-t border-gray-200 rounded-b dark:border-gray-600">
        <Button
          type="button"
          onClick={() => {
            Modal.hideModal("error-modal");
          }}
        >
          Close
        </Button>
      </div>
    </>
  );
}

export default function Mint() {
  const computer = useContext(ComputerContext);
  const [successRev, setSuccessRev] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const onSubmit = async (e: React.SyntheticEvent) => {
    e.preventDefault();
    if (!computer) {
      return;
    }
    try {
      const { tx, effect } = await computer.encode({
        exp: `new Counter()`,
        mod: NEXT_PUBLIC_COUNTER_MOD_SPEC,
      });
      await computer.broadcast(tx);

      const counter = effect.res as SmartContract<typeof Counter>;
      setSuccessRev(counter._id);
      Modal.showModal("success-modal");
    } catch (err) {
      console.log(err);
      if (err instanceof Error) {
        setErrorMsg(err.message);
        Modal.showModal("error-modal");
      }
    }
  };

  return (
    <>
      <form onSubmit={onSubmit}>
        <Button id="mint-counter-button" type="submit" className="mt-1 w-full sm:w-auto">
          Mint Counter
        </Button>
      </form>
      <Modal.Component
        title={"Success"}
        content={SuccessContent}
        contentData={successRev}
        id={"success-modal"}
      />
      <Modal.Component
        title={"Error"}
        content={ErrorContent}
        contentData={errorMsg}
        id={"error-modal"}
      />
    </>
  );
}
