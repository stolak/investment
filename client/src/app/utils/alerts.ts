import Swal from 'sweetalert2';

const CONFIRM_COLOR = '#0c2d48';

export function alertError(title: string, text?: string) {
  return Swal.fire({ icon: 'error', title, text, confirmButtonColor: CONFIRM_COLOR });
}

export function alertSuccess(title: string, text?: string) {
  return Swal.fire({ icon: 'success', title, text, confirmButtonColor: CONFIRM_COLOR });
}

export function alertWarning(title: string, text?: string) {
  return Swal.fire({ icon: 'warning', title, text, confirmButtonColor: CONFIRM_COLOR });
}

export async function confirmAction(
  title: string,
  text?: string,
  confirmButtonText = 'Yes'
) {
  const result = await Swal.fire({
    icon: 'warning',
    title,
    text,
    showCancelButton: true,
    confirmButtonText,
    cancelButtonText: 'Cancel',
    confirmButtonColor: CONFIRM_COLOR,
    cancelButtonColor: '#6b7280'
  });
  return result.isConfirmed;
}
