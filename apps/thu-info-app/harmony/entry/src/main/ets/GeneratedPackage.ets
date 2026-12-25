import { RNPackage, TurboModulesFactory } from '@rnoh/react-native-openharmony/ts';
import type {
  TurboModule,
  TurboModuleContext
} from '@rnoh/react-native-openharmony/ts';
import { TM } from "@rnoh/react-native-openharmony/generated/ts"
import { NetworkUtilsModule } from './turbomodule/NetworkUtilsModule';
import { WidgetModule } from './turbomodule/WidgetModule';
import { PasskeyModule } from './turbomodule/PasskeyModule';
import { FileShareModule } from './turbomodule/FileShareModule';
class GeneratedTurboModulesFactory extends TurboModulesFactory {
  createTurboModule(name: string): TurboModule | null {
    if (name === FileShareModule.NAME) {
      return new FileShareModule(this.ctx);
    }
    if (name === TM.RTNNativeNetworkUtils.NAME) {
      return new NetworkUtilsModule(this.ctx);
    }
    if (name === TM.RTNWidget.NAME) {
      return new WidgetModule(this.ctx);
    }
    if (name === TM.RTNPasskey.NAME) {
      return new PasskeyModule(this.ctx);
    }
    return null;
  }
  hasTurboModule(name: string): boolean {
    return name === FileShareModule.NAME || name === TM.RTNNativeNetworkUtils.NAME ||
      name === TM.RTNWidget.NAME || name === TM.RTNPasskey.NAME;
  }
}
export class GeneratedPackage extends RNPackage {
  createTurboModulesFactory(ctx: TurboModuleContext): TurboModulesFactory {
    return new GeneratedTurboModulesFactory(ctx);
  }
}
