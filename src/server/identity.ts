/**
 * Face verification providers. S.Campus ships only the simulated one, for demo mode.
 * To go live, implement FaceVerifier with a certified liveness and matching service and return it below.
 * A live provider must run its own liveness capture. Never accept an uploaded photograph here.
 */
export interface FaceVerifier {
  name: string;
  simulated: boolean;
  verify(input: { studentId: string; simulate?: "match" | "fail"; providerToken?: string }): Promise<{ passed: boolean; reason: string }>;
}
const simulated: FaceVerifier = {
  name: "Simulated demo",
  simulated: true,
  async verify({ simulate }) {
    return simulate === "match"
      ? { passed: true, reason: "Simulated match. No face was analysed." }
      : { passed: false, reason: "Simulated mismatch. No face was analysed." };
  },
};
export const getVerifier = (demoMode: boolean): FaceVerifier | null => (demoMode ? simulated : null);
