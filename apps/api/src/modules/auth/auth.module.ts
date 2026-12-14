import { Module, forwardRef } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'
import { UsersModule } from '../users/users.module'
import { MailModule } from '../mail/mail.module'
import { EmailVerificationModule } from '../email-verification/email-verification.module'
import { RolesModule } from '../roles/roles.module'
import { AffiliatesModule } from '../affiliates/affiliates.module'
import { AuthService } from './auth.service'
import { AuthController } from './auth.controller'
import { AdminAuthController } from './admin-auth.controller'
import { JwtModule } from '@nestjs/jwt'
import { PassportModule } from '@nestjs/passport'
import { ConfigModule, ConfigService } from '@nestjs/config'
import { JwtStrategy } from './jwt.strategy'
import { JwtAuthGuard } from './jwt-auth.guard'
import { RefreshToken } from './entities/refresh-token.entity'
import { SubscribedPlan } from '../subscriptions/entities/subscribed-plan.entity'
import { AccessPassPurchase } from '../access-passes/entities/access-pass-purchase.entity'
import { VerificationCode } from '../email-verification/entities/verification-code.entity'


@Module({
  imports: [
    UsersModule,
    MailModule,
    EmailVerificationModule,
    RolesModule,
    forwardRef(() => AffiliatesModule),
    TypeOrmModule.forFeature([RefreshToken, SubscribedPlan, AccessPassPurchase, VerificationCode]),
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get('JWT_SECRET'),
        signOptions: { expiresIn: config.get('JWT_EXPIRES_IN') || '1h' },
      }),
    }),
  ],
  providers: [AuthService, JwtStrategy, JwtAuthGuard],
  controllers: [AuthController, AdminAuthController],
  exports: [AuthService, JwtAuthGuard, JwtStrategy, JwtModule],
})
export class AuthModule {}
