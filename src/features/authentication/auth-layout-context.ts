import { createContext, useContext, useEffect } from "react";

export const AuthLayoutWidthContext = createContext<
	((wide: boolean) => void) | null
>(null);

export function useSetWideAuthLayout(wide: boolean) {
	const setWide = useContext(AuthLayoutWidthContext);
	useEffect(() => {
		setWide?.(wide);
		return () => {
			setWide?.(false);
		};
	}, [setWide, wide]);
}
