"use client";

import { SESSION_REQUEST_LIMITS } from "@wcs/core";
import { useTranslations } from "next-intl";
import styles from "./booking-form.module.css";
import { errorProps, FieldError, type FieldErrors } from "./field-error";
import type { BookingFormState, PetEntry } from "./form-types";

// One to five pets (F-14 AC-014, screens 01 and 02): each has a name, a breed
// and an age; any can be removed except the last.

export const MAX_PETS = SESSION_REQUEST_LIMITS.pets;

export function Pets({
  pets,
  nextPetId,
  errors,
  onChange,
}: {
  pets: readonly PetEntry[];
  nextPetId: number;
  errors: FieldErrors;
  onChange: (patch: Partial<BookingFormState>) => void;
}) {
  const t = useTranslations("Booking");
  const replace = (id: number, patch: Partial<PetEntry>) =>
    onChange({
      pets: pets.map((pet) => (pet.id === id ? { ...pet, ...patch } : pet)),
    });
  const fields = [
    ["name", "petNameLabel", SESSION_REQUEST_LIMITS.petName],
    ["breed", "petBreedLabel", SESSION_REQUEST_LIMITS.petBreed],
    ["age", "petAgeLabel", SESSION_REQUEST_LIMITS.petAge],
  ] as const;
  return (
    <fieldset className={styles.group}>
      <legend className={styles.legend}>{t("petsLegend")}</legend>
      <FieldError errors={errors} name="pets" />
      <div className={styles.choices}>
        {pets.map((pet, index) => (
          <div key={pet.id} className={styles.choice}>
            <div className={styles.choiceHead}>
              <span className={styles.choiceNumber}>
                {t("petNumber", { n: index + 1 })}
              </span>
              {pets.length > 1 ? (
                <button
                  type="button"
                  className={styles.linkButton}
                  aria-label={t("removePetLabel", { n: index + 1 })}
                  onClick={() =>
                    onChange({ pets: pets.filter((p) => p.id !== pet.id) })
                  }
                >
                  {t("removePet")}
                </button>
              ) : null}
            </div>
            {fields.map(([key, labelKey, max]) => (
              <label key={key} className={styles.field}>
                <span className={styles.label}>
                  {t(labelKey)}{" "}
                  <span aria-hidden="true">{t("requiredMark")}</span>
                </span>
                <input
                  type="text"
                  name={`pet${pet.id}${key}`}
                  value={pet[key]}
                  required
                  maxLength={max}
                  {...errorProps(errors, `pets.${index}.${key}`)}
                  className={styles.input}
                  onChange={(event) =>
                    replace(pet.id, { [key]: event.target.value })
                  }
                />
                <FieldError errors={errors} name={`pets.${index}.${key}`} />
              </label>
            ))}
          </div>
        ))}
      </div>
      {pets.length < MAX_PETS ? (
        <button
          type="button"
          className={styles.addButton}
          onClick={() =>
            onChange({
              pets: [...pets, { id: nextPetId, name: "", breed: "", age: "" }],
              nextPetId: nextPetId + 1,
            })
          }
        >
          {t("addPet")}
        </button>
      ) : null}
    </fieldset>
  );
}
