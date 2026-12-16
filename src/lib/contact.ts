export const contactLimits = {
  nombre: 100,
  correo: 254,
  proyecto: 2500,
} as const;

export const contactEmailPattern = /^[a-z\d.!#$%&'*+/=?^_`{|}~-]+@(?:[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?\.)+[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?$/i;
