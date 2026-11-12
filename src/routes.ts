import { Router } from 'express';
import { env } from './config/env.js';
import { apiKey } from './middlewares/apiKey.js';
import { bankAvailability } from './middlewares/bankAvailability.js';
import { demoKey } from './middlewares/demoKey.js';
import { resolveBank } from './middlewares/resolveBank.js';
import { CollectionAccountController } from './modules/collectionAccount/collectionAccount.controller.js';
import { CollectionAccountRepository } from './modules/collectionAccount/collectionAccount.repository.js';
import { createCollectionAccountRouter } from './modules/collectionAccount/collectionAccount.routes.js';
import { CollectionAccountService } from './modules/collectionAccount/collectionAccount.service.js';
import { CvuController } from './modules/cvu/cvu.controller.js';
import { CvuRepository } from './modules/cvu/cvu.repository.js';
import { createAccountRouter, createCvuRouter } from './modules/cvu/cvu.routes.js';
import { CvuService } from './modules/cvu/cvu.service.js';
import { DemoController } from './modules/demo/demo.controller.js';
import { createDemoRouter } from './modules/demo/demo.routes.js';
import { DemoService } from './modules/demo/demo.service.js';
import { TransferController } from './modules/transfer/transfer.controller.js';
import { TransferRepository } from './modules/transfer/transfer.repository.js';
import { createTransferRouter } from './modules/transfer/transfer.routes.js';
import { TransferService } from './modules/transfer/transfer.service.js';
import { WebhookService } from './modules/webhook/webhook.service.js';

export function createRouter(): Router {
  const router = Router();
  const demoService = new DemoService();
  router.use('/api/v1/banks/:bank/demo', resolveBank, demoKey, createDemoRouter(new DemoController(demoService)));
  const bankRouter = Router({ mergeParams: true });
  bankRouter.use(resolveBank);
  bankRouter.use(bankAvailability(demoService, env.SLOW_MODE_DELAY_MS));
  bankRouter.use(apiKey);
  const cvuController = new CvuController(new CvuService(new CvuRepository()));
  bankRouter.use('/cvus', createCvuRouter(cvuController));
  bankRouter.use('/accounts', createAccountRouter(cvuController));
  bankRouter.use('/transfers', createTransferRouter(new TransferController(new TransferService(new TransferRepository(), new WebhookService()))));
  bankRouter.use('/collection-account', createCollectionAccountRouter(new CollectionAccountController(new CollectionAccountService(new CollectionAccountRepository()))));
  router.use('/api/v1/banks/:bank', bankRouter);
  return router;
}
