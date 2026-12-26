import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useRef, useState } from 'react';
export const TypeSelectionDropdown = ({ id, onSelectMethod, dropdownList, selectedType }) => {
    const [type, setType] = useState(selectedType || 'Type');
    const [open, setOpen] = useState(false);
    const rootRef = useRef(null);
    useEffect(() => {
        if (selectedType)
            setType(selectedType);
    }, [selectedType]);
    useEffect(() => {
        if (!open)
            return undefined;
        const onPointerDown = (event) => {
            if (!rootRef.current?.contains(event.target))
                setOpen(false);
        };
        const onKeyDown = (event) => {
            if (event.key === 'Escape')
                setOpen(false);
        };
        document.addEventListener('mousedown', onPointerDown);
        document.addEventListener('keydown', onKeyDown);
        return () => {
            document.removeEventListener('mousedown', onPointerDown);
            document.removeEventListener('keydown', onKeyDown);
        };
    }, [open]);
    const handleClick = (clickType) => {
        setType(clickType);
        onSelectMethod(clickType);
        setOpen(false);
    };
    return (_jsxs("div", { ref: rootRef, className: "relative inline-block text-left", children: [_jsxs("button", { id: `dropdownButton${id}`, "aria-haspopup": "listbox", "aria-expanded": open, "aria-controls": `dropdownMenu${id}`, className: "flex justify-between w-32 text-gray-900 bg-white border border-gray-300 focus:outline-none hover:bg-gray-100 focus:ring-4 focus:ring-gray-200 font-medium rounded-lg text-sm px-5 py-2.5 text-center inline-flex items-center dark:bg-gray-800 dark:text-white dark:border-gray-600 dark:hover:bg-gray-700 dark:hover:border-gray-600 dark:focus:ring-gray-700", type: "button", onClick: () => setOpen((value) => !value), children: [type, _jsx("svg", { className: "w-2.5 h-2.5", "aria-hidden": "true", xmlns: "http://www.w3.org/2000/svg", fill: "none", viewBox: "0 0 10 6", children: _jsx("path", { stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "2", d: "m1 1 4 4 4-4" }) })] }), _jsx("div", { id: `dropdownMenu${id}`, role: "listbox", className: `absolute left-0 z-50 mt-1 w-44 divide-y divide-gray-100 rounded-lg bg-white shadow dark:bg-gray-700 ${open ? '' : 'hidden'}`, children: _jsx("ul", { className: "py-2 text-sm text-gray-700 dark:text-gray-200", "aria-labelledby": `dropdownButton${id}`, children: (dropdownList ?? []).map((option, index) => (_jsx("li", { children: _jsx("span", { onClick: () => {
                                handleClick(option);
                            }, className: "block px-4 py-2 hover:bg-gray-100 dark:hover:bg-gray-600 dark:hover:text-white", children: option }) }, index))) }) })] }));
};
