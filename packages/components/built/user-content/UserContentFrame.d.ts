import { type Ref } from 'react';
/** One iframe policy for the playground and for every render() embed. */
export declare function UserContentFrame({ origin, title, frameRef, hidden, }: {
    origin: string;
    title: string;
    frameRef: Ref<HTMLIFrameElement>;
    hidden?: boolean;
}): import("react").JSX.Element;
