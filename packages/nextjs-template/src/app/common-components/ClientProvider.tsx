"use client";

import React, { useEffect, useState } from "react";
import { UtilsProvider } from "./UtilsContext";
import { ComputerContext } from "./ComputerContext";
import { getComputer } from "./Auth";
import { Computer } from "@bitcoin-computer/lib";
import dynamic from "next/dynamic";
import { ThemeProvider } from "@/components/theme-provider";
import { Toaster } from "@/components/ui/sonner";

const Wallet = dynamic(() => import("./Wallet").then((mod) => mod.Wallet), {
  ssr: false,
});

const Navbar = dynamic(() => import("./Navbar").then((mod) => mod.Navbar), {
  ssr: false,
});

const LoginModal = dynamic(
  () => import("./Auth").then((mod) => mod.Auth.LoginModal),
  { ssr: false },
);

export function ClientProviders({ children }: { children: React.ReactNode }) {
  const [computer, setComputer] = useState<Computer | null>(null);
  useEffect(() => {
    if (typeof window !== "undefined") {
      setComputer(getComputer());
    }
  }, []);

  return (
    <ThemeProvider>
      <UtilsProvider>
        <ComputerContext.Provider value={computer}>
          {computer ? (
            <>
              <LoginModal />
              <Wallet />
              <Navbar />
              <div className="m-4 bg-muted">{children}</div>
            </>
          ) : (
            <></>
          )}
        </ComputerContext.Provider>
        <Toaster />
      </UtilsProvider>
    </ThemeProvider>
  );
}
