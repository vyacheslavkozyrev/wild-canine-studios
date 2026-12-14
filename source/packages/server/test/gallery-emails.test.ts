import { describe, expect, it } from "vitest";
import { setup } from "./email-send-setup";

const data = {
  clientName: "Ann Lee",
  galleryLink: "https://wildcaninestudios.example/gallery/tok123",
  closesOn: "February 10, 2027",
};

describe("F-18 gallery emails", () => {
  it.each([
    ["en", "Hello Ann Lee,", "Your password: K7mP2xQ9"],
    ["es", "Hola Ann Lee:", "Su contraseña: K7mP2xQ9"],
  ] as const)(
    "F-18 AC-008 gallery-published in %s carries the link, the close date and the password",
    async (language, greeting, passwordLine) => {
      const { service, sender } = await setup();
      const result = await service.sendEmail({
        key: "gallery-published",
        language,
        to: "ann@x.com",
        data: { ...data, petName: "Rex", password: "K7mP2xQ9" },
      });
      expect(result.ok).toBe(true);
      const mail = sender.sent[0];
      expect(mail?.text).toContain(greeting);
      expect(mail?.text).toContain(data.galleryLink);
      expect(mail?.text).toContain(passwordLine);
      expect(mail?.text).toContain("Rex");
      expect(mail?.text).toContain(data.closesOn);
    },
  );

  it.each([
    ["en", "Hello Ann Lee,"],
    ["es", "Hola Ann Lee:"],
  ] as const)(
    "F-18 AC-042 gallery-access-resent in %s carries the link and never a password",
    async (language, greeting) => {
      const { service, sender } = await setup();
      const result = await service.sendEmail({
        key: "gallery-access-resent",
        language,
        to: "ann@x.com",
        data,
      });
      expect(result.ok).toBe(true);
      const mail = sender.sent[0];
      expect(mail?.text).toContain(greeting);
      expect(mail?.text).toContain(data.galleryLink);
      expect(mail?.text).toContain(data.closesOn);
      expect(mail?.text).not.toMatch(/password|contraseña/i);
    },
  );
});
