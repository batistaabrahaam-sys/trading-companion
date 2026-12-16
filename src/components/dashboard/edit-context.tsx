"use client";

import { createContext, useContext } from "react";

export interface WidgetEditCtx {
  editing: boolean;
  hide: () => void;
  handleProps: Record<string, unknown>;
}

export const WidgetEditContext = createContext<WidgetEditCtx>({ editing: false, hide: () => {}, handleProps: {} });
export const useWidgetEdit = () => useContext(WidgetEditContext);
