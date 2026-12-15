import ContactLink from "./ContactLink";
import { Phone, Send } from "./icons";

export default function HeroContacts() {
  return (
    <>
      <ContactLink className="ds-focus" kind="phone" place="service" aria-label="Позвонить">
        <Phone aria-hidden="true" />
      </ContactLink>
      <ContactLink className="ds-focus" kind="telegram" place="service" aria-label="Telegram">
        <Send aria-hidden="true" />
      </ContactLink>
      <ContactLink className="ds-focus" kind="whatsapp" place="service" aria-label="WhatsApp">
        <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="currentColor">
          <path fillRule="evenodd" d="M12 1a11 11 0 1 1-5.3 20.64L1 23.2l1.55-5.66A11 11 0 0 1 12 1Zm0 1.94a9.06 9.06 0 0 0-7.38 14.32l-.9 3.19 3.3-.89A9.06 9.06 0 1 0 12 2.94Z" />
          <path d="M8.2 6.7h.76c.32 0 .45.12.6.48l1.04 2.5c.22.56-.55 1.24-1 1.77-.17.21-.15.38-.03.6a8.37 8.37 0 0 0 3.94 3.38c.3.12.47.06.65-.15l1.18-1.42c.21-.26.41-.25.71-.13l2.53 1.19c.29.14.32.25.29.61-.14 1.69-1.6 2.64-3.13 2.59-3.6-.13-9.36-5.02-9.36-8.47 0-1.51 1.16-2.95 1.82-2.95Z" />
        </svg>
      </ContactLink>
    </>
  );
}
