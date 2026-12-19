export type RegistrationFieldErrors = {
  name?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateRegistrationForm(input: {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
}): RegistrationFieldErrors {
  const errors: RegistrationFieldErrors = {};
  if (!input.name.trim() || input.name.trim().length > 100) {
    errors.name = "Enter your name (1 to 100 characters).";
  }
  const email = input.email.trim();
  if (!email) {
    errors.email = "Enter your email address.";
  } else if (email.length > 254 || !EMAIL_PATTERN.test(email)) {
    errors.email = "Enter a valid email address.";
  }
  if (input.password.length < 8 || input.password.length > 128) {
    errors.password = "Password must be 8 to 128 characters.";
  }
  if (!input.confirmPassword) {
    errors.confirmPassword = "Confirm your password.";
  } else if (input.password !== input.confirmPassword) {
    errors.confirmPassword = "Passwords do not match.";
  }
  return errors;
}

export function hasRegistrationErrors(errors: RegistrationFieldErrors): boolean {
  return Object.keys(errors).length > 0;
}
