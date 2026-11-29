export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { akhiriSemuaSesiSaatMulai } = await import("./server/auth/service");
  try {
    await akhiriSemuaSesiSaatMulai();
  } catch (err) {
    console.error(`Gagal mengakhiri sesi lama: ${err instanceof Error ? err.message : String(err)}`);
  }
}
