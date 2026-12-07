import type { PortfolioPhotoDocument } from "@wcs/core";

/** A launch photo: the record without its place and state among the photos. */
type LaunchPhoto = Pick<
  PortfolioPhotoDocument,
  "id" | "imagePath" | "width" | "height" | "description" | "caption"
>;

/** The photographer's own photos from the F-02 prototype (F-06 D3). */
export const FEATURED_PHOTOS: readonly LaunchPhoto[] = [
  {
    id: "dog-09",
    imagePath: "/portfolio/dog-09.jpg",
    width: 1000,
    height: 1280,
    description: {
      en: "A husky with blue eyes lies in autumn leaves under a warm evening glow",
      es: "Un husky de ojos azules echado entre hojas de otoño bajo una cálida luz de atardecer",
    },
    caption: {
      en: "A husky in autumn leaves",
      es: "Un husky entre hojas de otoño",
    },
  },
  {
    id: "dog-19",
    imagePath: "/portfolio/dog-19.jpg",
    width: 811,
    height: 1280,
    description: {
      en: "A smiling tan dog in a blue “Adopt me” bandana stands on a log in the woods",
      es: "Un perro color canela sonriente con una pañoleta azul de “Adopt me” de pie sobre un tronco en el bosque",
    },
    caption: {
      en: "Adopt me",
      es: "Adopt me",
    },
  },
  {
    id: "dog-26",
    imagePath: "/portfolio/dog-26.jpg",
    width: 804,
    height: 1280,
    description: {
      en: "A young husky with a yellow scarf sits on a tree stump in an autumn forest",
      es: "Un husky joven con una bufanda amarilla sentado sobre un tocón en un bosque de otoño",
    },
    caption: {
      en: "A young husky on a stump",
      es: "Un husky joven sobre un tocón",
    },
  },
  {
    id: "dog-15",
    imagePath: "/portfolio/dog-15.jpg",
    width: 853,
    height: 1280,
    description: {
      en: "A tan dog with a teal collar sits and smiles on a forest trail",
      es: "Un perro color canela con un collar turquesa sentado y sonriente en un sendero del bosque",
    },
    caption: {
      en: "A smile on the trail",
      es: "Una sonrisa en el sendero",
    },
  },
  {
    id: "dog-06",
    imagePath: "/portfolio/dog-06.jpg",
    width: 1105,
    height: 1280,
    description: {
      en: "A small chihuahua in a pink plaid coat sits on a mossy tree stump",
      es: "Un chihuahua pequeño con un abrigo rosa a cuadros sentado sobre un tocón con musgo",
    },
    caption: {
      en: "Small dog, big coat",
      es: "Perro pequeño, abrigo grande",
    },
  },
  {
    id: "dog-23",
    imagePath: "/portfolio/dog-23.jpg",
    width: 853,
    height: 1280,
    description: {
      en: "A golden puppy in a bee costume sits among autumn leaves",
      es: "Un cachorro dorado disfrazado de abeja sentado entre hojas de otoño",
    },
    caption: {
      en: "A bee among the leaves",
      es: "Una abeja entre las hojas",
    },
  },
];
