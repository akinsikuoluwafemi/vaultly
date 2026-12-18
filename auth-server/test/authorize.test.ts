import { describe, expect, it, vi } from "vitest";
import { authorize } from "../src/middleware/authorize";

function run(roles: string[], ...needed: string[]) {
  const req: any = { user: { roles } };
  const res: any = { status: vi.fn().mockReturnThis(), json: vi.fn() };
  const next = vi.fn();
  authorize(...needed)(req, res, next);
  return { res, next };
}

describe("", () => {
  it("lets an admin delete users", () => {
    expect(run(["admin"], "users:delete").next).toHaveBeenCalledOnce();
  });

  it("stops a viewer from inviting people", () => {
    const { res, next } = run(["viewer"], "users:write");
    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });

  it("gives an unknown role nothing", () => {
    expect(run(["superuser"], "users:read").next).not.toHaveBeenCalled();
  });
})