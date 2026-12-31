import { toast } from "sonner";
import { createElement } from "react";
import { PrivacyText } from "@/components/privacy-text";
import { toApiMessage, type ApiMessage } from "@/lib/api";

const ERROR_DURATION = 6000;

export const notify = {
  /** Success toast rendering the API's message/description with reactive privacy masking. */
  success: (payload: Partial<ApiMessage> | undefined) =>
    toast.success(createElement(PrivacyText, { text: payload?.message ?? "" }), {
      description: payload?.description
        ? createElement(PrivacyText, { text: payload.description })
        : undefined,
    }),
  /** Error toast rendering the API error's message/description with reactive privacy masking. */
  error: (err: unknown) => {
    const { message, description } = toApiMessage(err);
    return toast.error(createElement(PrivacyText, { text: message }), {
      description: description
        ? createElement(PrivacyText, { text: description })
        : undefined,
      duration: ERROR_DURATION,
    });
  },
};
