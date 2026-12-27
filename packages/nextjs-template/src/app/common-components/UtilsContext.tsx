import React, { createContext, ReactNode, useContext, useMemo, useState } from "react";
import { toast as sonnerToast } from "sonner";
import { Loader } from "./Loader";

interface ToastApi {
  success: (message: string) => void;
  error: (message: string) => void;
  info: (message: string) => void;
  warning: (message: string) => void;
}

interface UtilsContextProps {
  toast: ToastApi;
  showLoader: (show: boolean) => void;
}

const utilsContext = createContext<UtilsContextProps | undefined>(undefined);

export const useUtilsComponents = (): UtilsContextProps => {
  const context = useContext(utilsContext);
  if (!context) {
    throw new Error("useUtilsComponents must be used within a UtilsProvider");
  }
  return context;
};

interface UtilsProviderProps {
  children: ReactNode;
}

export const UtilsProvider: React.FC<UtilsProviderProps> = ({ children }) => {
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const toast = useMemo<ToastApi>(
    () => ({
      success: (message) => sonnerToast.success(message),
      error: (message) => sonnerToast.error(message),
      info: (message) => sonnerToast.info(message),
      warning: (message) => sonnerToast.warning(message),
    }),
    [],
  );

  const showLoader = (show: boolean) => {
    setIsLoading(show);
  };

  return (
    <utilsContext.Provider value={{ toast, showLoader }}>
      {children}
      {isLoading && <Loader />}
    </utilsContext.Provider>
  );
};
