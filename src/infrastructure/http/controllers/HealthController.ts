import type { Request, Response } from 'express';

/** Sonda de vida para orquestadores (Kubernetes, ECS) y balanceadores. */
export class HealthController {
  constructor(private readonly serviceVersion: string) {}

  check = (_req: Request, res: Response): void => {
    res.status(200).json({
      status: 'ok',
      service: 'carbon-tracker-service',
      version: this.serviceVersion,
      uptimeSeconds: Math.round(process.uptime()),
    });
  };
}
