"use client";
import { createContext, type ReactNode, useContext } from "react";

/**
 * What a screen's layout puts straight under its title: on a desktop page that stands alone in the
 * middle (`centeredOnDesktop`), the account's figure tiles. The layout provides it, `SubHeader`
 * renders it, so the title stays first and the page does not float in an empty one.
 */
export const AfterHeader = createContext<ReactNode>(null);

export const useAfterHeader = () => useContext(AfterHeader);
