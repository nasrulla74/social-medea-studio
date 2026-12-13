import { AccountController, WorkspaceAdminController } from './account.controller'
import { Module, Global } from '@nestjs/common'
import { JwtModule } from '@nestjs/jwt'

import { AuthController } from './auth.controller'
import { AuthService } from './auth.service'
import { LoginAttemptService } from './login-attempt.service'

import {
  AUTH_CONFIG,
  getAuthSecret,
} from './auth.config'

@Global()
@Module({
  imports: [
    JwtModule.registerAsync({
      useFactory: () => ({
        secret: getAuthSecret(),

        signOptions: {
          algorithm: 'HS256',
          issuer: AUTH_CONFIG.issuer,
          audience: AUTH_CONFIG.audience,
          expiresIn: AUTH_CONFIG.accessTokenSeconds,
        },

        verifyOptions: {
          algorithms: ['HS256'],
          issuer: AUTH_CONFIG.issuer,
          audience: AUTH_CONFIG.audience,
        },
      }),
    }),
  ],

  controllers: [AuthController, AccountController, WorkspaceAdminController],

  providers: [
    AuthService,
    LoginAttemptService,
  ],

  exports: [AuthService],
})
export class AuthModule {}
